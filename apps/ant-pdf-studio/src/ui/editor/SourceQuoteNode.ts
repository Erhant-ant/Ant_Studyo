import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import React from 'react';
import { ExternalLink, BookOpen } from 'lucide-react';
import type { NormalizedRect, SourceLinkPayload } from '../../core/storage/types';

export interface SourceQuoteOptions {
  onJumpToSource?: (payload: SourceLinkPayload) => void;
  jumpLabel?: string;
}

const SourceQuoteView: React.FC<NodeViewProps> = ({ node, extension }) => {
  const attrs = node.attrs as SourceLinkPayload;
  const opts = extension.options as SourceQuoteOptions;

  const handleJump = () => {
    opts.onJumpToSource?.({
      sourceDocId: attrs.sourceDocId || '',
      sourceDocName: attrs.sourceDocName || '',
      fileHash: attrs.fileHash || '',
      pageNumber: Number(attrs.pageNumber) || 1,
      printedPageLabel: attrs.printedPageLabel,
      rects: Array.isArray(attrs.rects) ? (attrs.rects as NormalizedRect[]) : [],
      quoteText: attrs.quoteText || '',
      transferredAt: Number(attrs.transferredAt) || Date.now(),
      citationId: attrs.citationId,
      citationLabel: attrs.citationLabel,
    });
  };

  return React.createElement(
    NodeViewWrapper,
    {
      className: 'ant-source-quote-card',
      'data-source-id': attrs.sourceDocId || '',
      'data-page': String(attrs.pageNumber || 1),
    },
    React.createElement(
      'blockquote',
      { className: 'ant-source-quote-body' },
      attrs.quoteText || '',
    ),
    React.createElement(
      'div',
      { className: 'ant-source-quote-footer', contentEditable: false },
      React.createElement(
        'span',
        { className: 'ant-source-quote-meta' },
        React.createElement(BookOpen, { size: 13, 'aria-hidden': true }),
        React.createElement(
          'span',
          null,
          attrs.citationLabel || `${attrs.sourceDocName || 'PDF'}, s. ${attrs.printedPageLabel || attrs.pageNumber || 1}`,
        ),
      ),
      React.createElement(
        'button',
        {
          type: 'button',
          className: 'ant-source-jump-btn',
          onClick: handleJump,
          title: `${attrs.sourceDocName} — Page ${attrs.pageNumber}`,
        },
        React.createElement(ExternalLink, { size: 12, 'aria-hidden': true }),
        React.createElement('span', null, opts.jumpLabel || 'Kaynağa Git'),
      ),
    ),
  );
};

export const SourceQuoteNode = Node.create<SourceQuoteOptions>({
  name: 'sourceQuote',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      onJumpToSource: undefined,
      jumpLabel: 'Kaynağa Git',
    };
  },

  addAttributes() {
    return {
      sourceDocId: { default: '' },
      sourceDocName: { default: '' },
      fileHash: { default: '' },
      pageNumber: { default: 1 },
      printedPageLabel: { default: '' },
      rects: { default: [] },
      quoteText: { default: '' },
      transferredAt: { default: 0 },
      citationId: { default: '' },
      citationLabel: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="source-quote"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'source-quote', class: 'ant-source-quote-card' }),
      ['blockquote', {}, String(HTMLAttributes.quoteText ?? '')],
      ['p', {}, String(HTMLAttributes.citationLabel ?? HTMLAttributes.sourceDocName ?? '')],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(SourceQuoteView);
  },
});
