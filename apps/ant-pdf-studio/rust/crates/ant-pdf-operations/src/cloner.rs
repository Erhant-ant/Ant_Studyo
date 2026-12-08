use std::collections::{HashMap, HashSet};

use ant_core::{AntError, AntResult, EngineLimits};
use lopdf::{Dictionary, Document, Object, ObjectId, Stream};

use crate::ops::BlankPageSize;

/// Inheritable page attributes per ISO 32000-1 Table 30.
const INHERITABLE_PAGE_KEYS: &[&[u8]] = &[b"MediaBox", b"CropBox", b"Resources", b"Rotate"];

/// Keys on a `/Page` dictionary that point outside the page's self-contained subgraph
/// (stale parent tree, structure tree parents, article beads) and must not be blindly copied.
const SKIPPED_PAGE_KEYS: &[&[u8]] = &[b"Parent", b"StructParents", b"B"];

/// Isolated reachable-subgraph copier for a single source PDF document.
///
/// Reuses already-copied indirect objects within the same source document (shared fonts,
/// images, XObjects, ExtGStates) while allocating a distinct `/Page` dictionary ID for
/// every copied page slot (so duplicating a page with different rotations never conflicts).
pub struct SubgraphCopier<'a> {
    src: &'a Document,
    page_tree_nodes: &'a HashSet<ObjectId>,
    remap: HashMap<ObjectId, ObjectId>,
    limits: &'a EngineLimits,
}

impl<'a> SubgraphCopier<'a> {
    pub fn new(
        src: &'a Document,
        page_tree_nodes: &'a HashSet<ObjectId>,
        limits: &'a EngineLimits,
    ) -> Self {
        Self {
            src,
            page_tree_nodes,
            remap: HashMap::new(),
            limits,
        }
    }

    /// Copies one page from `self.src` into `out` as a brand-new `/Page` object,
    /// materializing any inherited `/MediaBox`, `/CropBox`, `/Resources`, and `/Rotate`,
    /// and applying `rotate_delta` (degrees, multiple of 90).
    pub fn copy_page(
        &mut self,
        src_page_id: ObjectId,
        out: &mut Document,
        new_pages_root_id: ObjectId,
        rotate_delta: i64,
    ) -> AntResult<ObjectId> {
        let src_dict = self
            .src
            .get_dictionary(src_page_id)
            .map_err(|_| AntError::InvalidPdf {
                message: format!(
                    "Source page {} {} is missing or not a dictionary",
                    src_page_id.0, src_page_id.1
                ),
            })?;

        let mut merged_page_dict = src_dict.clone();
        materialize_inherited_attrs(self.src, src_page_id, &mut merged_page_dict, self.limits)?;

        // Ensure valid MediaBox fallback if broken source PDF lacked one completely.
        if merged_page_dict.get(b"MediaBox").is_err() {
            merged_page_dict.set(
                "MediaBox",
                Object::Array(vec![
                    Object::Real(0.0),
                    Object::Real(0.0),
                    Object::Real(595.28),
                    Object::Real(841.89),
                ]),
            );
        }

        let current_rot = read_rotate_angle(self.src, &merged_page_dict);
        let new_page_id = out.new_object_id();
        let mut out_dict = Dictionary::new();

        for (key, value) in merged_page_dict.iter() {
            if SKIPPED_PAGE_KEYS.contains(&key.as_slice()) {
                continue;
            }
            // Clone direct `/Contents` streams fresh per page copy so duplicating a page
            // never aliases mutable page content streams while still sharing all heavy `/Resources`.
            let copied_val = if key.as_slice() == b"Contents" {
                self.copy_contents_isolated(value, src_page_id, new_page_id, out, 0)?
            } else {
                self.copy_value(value, src_page_id, new_page_id, out, 0)?
            };
            out_dict.set(key.clone(), copied_val);
        }

        out_dict.set("Type", Object::Name(b"Page".to_vec()));
        out_dict.set("Parent", Object::Reference(new_pages_root_id));

        if rotate_delta != 0 {
            let next_rot = (current_rot + rotate_delta).rem_euclid(360);
            out_dict.set("Rotate", Object::Integer(next_rot));
        }

        out.objects
            .insert(new_page_id, Object::Dictionary(out_dict));
        Ok(new_page_id)
    }

    fn copy_contents_isolated(
        &mut self,
        contents_obj: &Object,
        src_page_id: ObjectId,
        new_page_id: ObjectId,
        out: &mut Document,
        depth: usize,
    ) -> AntResult<Object> {
        if depth > self.limits.max_nesting_depth {
            return Err(AntError::NestingDepthExceeded {
                max_depth: self.limits.max_nesting_depth,
            });
        }
        match contents_obj {
            Object::Reference(ref_id) => {
                if self.page_tree_nodes.contains(ref_id) {
                    return Ok(Object::Null);
                }
                match self.src.objects.get(ref_id) {
                    Some(Object::Array(arr)) => {
                        let mut copied_arr = Vec::with_capacity(arr.len());
                        for item in arr {
                            copied_arr.push(self.copy_contents_isolated(
                                item,
                                src_page_id,
                                new_page_id,
                                out,
                                depth + 1,
                            )?);
                        }
                        Ok(Object::Array(copied_arr))
                    }
                    Some(other) => {
                        if out.objects.len() >= self.limits.max_objects {
                            return Err(AntError::ObjectCountLimitExceeded {
                                actual: out.objects.len() + 1,
                                max_objects: self.limits.max_objects,
                            });
                        }
                        let fresh_id = out.new_object_id();
                        let cloned =
                            self.copy_value(other, src_page_id, new_page_id, out, depth + 1)?;
                        out.objects.insert(fresh_id, cloned);
                        Ok(Object::Reference(fresh_id))
                    }
                    None => Ok(Object::Null),
                }
            }
            Object::Array(arr) => {
                let mut copied_arr = Vec::with_capacity(arr.len());
                for item in arr {
                    copied_arr.push(self.copy_contents_isolated(
                        item,
                        src_page_id,
                        new_page_id,
                        out,
                        depth + 1,
                    )?);
                }
                Ok(Object::Array(copied_arr))
            }
            other => self.copy_value(other, src_page_id, new_page_id, out, depth + 1),
        }
    }

    fn copy_indirect(
        &mut self,
        src_id: ObjectId,
        src_page_id: ObjectId,
        new_page_id: ObjectId,
        out: &mut Document,
        depth: usize,
    ) -> AntResult<ObjectId> {
        if let Some(&existing) = self.remap.get(&src_id) {
            return Ok(existing);
        }
        if depth > self.limits.max_nesting_depth {
            return Err(AntError::NestingDepthExceeded {
                max_depth: self.limits.max_nesting_depth,
            });
        }
        if out.objects.len() >= self.limits.max_objects {
            return Err(AntError::ObjectCountLimitExceeded {
                actual: out.objects.len() + 1,
                max_objects: self.limits.max_objects,
            });
        }

        // Reserve target ID BEFORE recursing to break arbitrary indirect reference cycles in O(1).
        let new_id = out.new_object_id();
        self.remap.insert(src_id, new_id);

        let copied_obj = match self.src.objects.get(&src_id) {
            Some(obj) => self.copy_value(obj, src_page_id, new_page_id, out, depth + 1)?,
            None => Object::Null,
        };

        out.objects.insert(new_id, copied_obj);
        Ok(new_id)
    }

    fn copy_value(
        &mut self,
        obj: &Object,
        src_page_id: ObjectId,
        new_page_id: ObjectId,
        out: &mut Document,
        depth: usize,
    ) -> AntResult<Object> {
        if depth > self.limits.max_nesting_depth {
            return Err(AntError::NestingDepthExceeded {
                max_depth: self.limits.max_nesting_depth,
            });
        }

        match obj {
            Object::Reference(ref_id) => {
                if *ref_id == src_page_id {
                    return Ok(Object::Reference(new_page_id));
                }
                if self.page_tree_nodes.contains(ref_id) {
                    // Never pull old `/Pages` tree nodes or unselected sibling `/Page` objects
                    // into the extracted/merged subgraph.
                    return Ok(Object::Null);
                }
                let mapped =
                    self.copy_indirect(*ref_id, src_page_id, new_page_id, out, depth + 1)?;
                Ok(Object::Reference(mapped))
            }
            Object::Array(items) => {
                let mut copied = Vec::with_capacity(items.len());
                for item in items {
                    copied.push(self.copy_value(item, src_page_id, new_page_id, out, depth + 1)?);
                }
                Ok(Object::Array(copied))
            }
            Object::Dictionary(dict) => {
                let mut copied = Dictionary::new();
                for (k, v) in dict.iter() {
                    // Drop dangling `/P` (parent page) or `/Parent` references to uncopied pages.
                    if k.as_slice() == b"P" {
                        if let Ok(ref_id) = v.as_reference() {
                            if ref_id == src_page_id {
                                copied.set(k.clone(), Object::Reference(new_page_id));
                            }
                            continue;
                        }
                    }
                    if k.as_slice() == b"Parent" {
                        if let Ok(ref_id) = v.as_reference() {
                            if self.page_tree_nodes.contains(&ref_id) {
                                continue;
                            }
                        }
                    }
                    let val = self.copy_value(v, src_page_id, new_page_id, out, depth + 1)?;
                    copied.set(k.clone(), val);
                }
                Ok(Object::Dictionary(copied))
            }
            Object::Stream(stream) => {
                let mut copied_dict = Dictionary::new();
                for (k, v) in stream.dict.iter() {
                    let val = self.copy_value(v, src_page_id, new_page_id, out, depth + 1)?;
                    copied_dict.set(k.clone(), val);
                }
                copied_dict.set("Length", Object::Integer(stream.content.len() as i64));
                Ok(Object::Stream(Stream::new(
                    copied_dict,
                    stream.content.clone(),
                )))
            }
            // Scalar values (Null, Boolean, Integer, Real, Name, String) clone directly.
            scalar => Ok(scalar.clone()),
        }
    }
}

/// Inserts a blank page of standard `A4`, `A5`, or `Letter` dimensions into `out`.
pub fn insert_blank_page(
    out: &mut Document,
    pages_root_id: ObjectId,
    size: BlankPageSize,
    rotate_delta: i64,
) -> ObjectId {
    let (w, h) = match size {
        BlankPageSize::A4 => (595.28_f64, 841.89_f64),
        BlankPageSize::A5 => (419.53_f64, 595.28_f64),
        BlankPageSize::Letter => (612.0_f64, 792.0_f64),
    };
    let page_id = out.new_object_id();
    let mut dict = Dictionary::new();
    dict.set("Type", Object::Name(b"Page".to_vec()));
    dict.set("Parent", Object::Reference(pages_root_id));
    dict.set(
        "MediaBox",
        Object::Array(vec![
            Object::Real(0.0),
            Object::Real(0.0),
            Object::Real(w),
            Object::Real(h),
        ]),
    );
    dict.set("Resources", Object::Dictionary(Dictionary::new()));
    let rot = rotate_delta.rem_euclid(360);
    if rot != 0 {
        dict.set("Rotate", Object::Integer(rot));
    }
    out.objects.insert(page_id, Object::Dictionary(dict));
    page_id
}

/// Walks the `/Parent` chain upward (with cycle guard) and copies any missing inheritable
/// attributes (`/MediaBox`, `/CropBox`, `/Resources`, `/Rotate`) onto `target_dict`.
fn materialize_inherited_attrs(
    src: &Document,
    page_id: ObjectId,
    target_dict: &mut Dictionary,
    limits: &EngineLimits,
) -> AntResult<()> {
    let mut visited = HashSet::new();
    visited.insert(page_id);

    let mut parent_opt = target_dict
        .get(b"Parent")
        .ok()
        .and_then(|o| o.as_reference().ok());

    let mut depth = 0usize;
    while let Some(parent_id) = parent_opt {
        depth += 1;
        if depth > limits.max_nesting_depth {
            return Err(AntError::NestingDepthExceeded {
                max_depth: limits.max_nesting_depth,
            });
        }
        if !visited.insert(parent_id) {
            return Err(AntError::CyclicReferenceDetected);
        }

        let parent_dict = match src.get_dictionary(parent_id) {
            Ok(d) => d,
            Err(_) => break,
        };

        for key in INHERITABLE_PAGE_KEYS {
            if target_dict.get(key).is_err() {
                if let Ok(inherited_val) = parent_dict.get(key) {
                    target_dict.set(key.to_vec(), inherited_val.clone());
                }
            }
        }

        if INHERITABLE_PAGE_KEYS
            .iter()
            .all(|k| target_dict.get(k).is_ok())
        {
            break;
        }

        parent_opt = parent_dict
            .get(b"Parent")
            .ok()
            .and_then(|o| o.as_reference().ok());
    }

    Ok(())
}

fn read_rotate_angle(src: &Document, dict: &Dictionary) -> i64 {
    match dict.get(b"Rotate") {
        Ok(Object::Integer(v)) => *v,
        Ok(Object::Real(v)) => *v as i64,
        Ok(Object::Reference(r)) => match src.get_object(*r) {
            Ok(Object::Integer(v)) => *v,
            Ok(Object::Real(v)) => *v as i64,
            _ => 0,
        },
        _ => 0,
    }
}
