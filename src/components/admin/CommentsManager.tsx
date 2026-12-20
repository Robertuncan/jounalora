import React, { useEffect, useState } from 'react';
import { Check, MailOpen, MessageSquare, Reply, Trash2 } from 'lucide-react';
import type { ArticleComment, CommentStatus, ContactMessage } from '../../types';
import { adminApi } from '../../lib/api';
import { formatShortDate } from '../../lib/utils';

interface CommentsManagerProps {
  onChanged?: () => void;
  onNavigatePublic: (path: string) => void;
}

export function CommentsManager({ onChanged, onNavigatePublic }: CommentsManagerProps) {
  const [section, setSection] = useState<'comments' | 'messages'>('comments');
  const [statusFilter, setStatusFilter] = useState<'all' | CommentStatus>('all');
  const [comments, setComments] = useState<ArticleComment[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadComments = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listComments(statusFilter);
      setComments(res.comments);
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listMessages();
      setMessages(res.messages);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (section === 'comments') loadComments();
    else loadMessages();
  }, [section, statusFilter]);

  const handleModerate = async (id: string, status: CommentStatus) => {
    await adminApi.moderateComment(id, status);
    setNotice(`Comment moved to ${status}.`);
    await loadComments();
    onChanged?.();
  };

  const handleReplySubmit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    await adminApi.replyComment(id, replyText.trim());
    setReplyingId(null);
    setReplyText('');
    setNotice('Reply posted and parent comment approved.');
    await loadComments();
    onChanged?.();
  };

  const handleDeleteComment = async (id: string) => {
    await adminApi.deleteComment(id);
    setNotice('Comment deleted permanently.');
    await loadComments();
    onChanged?.();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[23px] font-normal text-[#1d2327]">Comments</h1>
        <div className="flex items-center gap-1 bg-white border border-[#c3c4c7] p-0.5 rounded-[3px]">
          <button
            type="button"
            onClick={() => setSection('comments')}
            className={`px-3 py-1 text-xs font-medium rounded-[2px] cursor-pointer ${section === 'comments' ? 'bg-[#2271b1] text-white' : 'text-[#50575e]'}`}
          >
            Article Comments
          </button>
          <button
            type="button"
            onClick={() => setSection('messages')}
            className={`px-3 py-1 text-xs font-medium rounded-[2px] cursor-pointer ${section === 'messages' ? 'bg-[#2271b1] text-white' : 'text-[#50575e]'}`}
          >
            Contact Inbox
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-3 py-2 text-xs bg-white border-l-4 border-l-[#00a32a]">{notice}</div>
      )}

      {section === 'comments' ? (
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#50575e]">
            {(['all', 'pending', 'approved', 'spam', 'trash'] as const).map((st, idx) => (
              <React.Fragment key={st}>
                {idx > 0 && <span className="text-[#c3c4c7]">|</span>}
                <button
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`capitalize cursor-pointer ${statusFilter === st ? 'font-semibold text-[#1d2327]' : 'text-[#2271b1] hover:underline'}`}
                >
                  {st}
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="bg-white border border-[#c3c4c7] overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#c3c4c7] bg-white">
                  <th className="py-2.5 px-4 font-semibold">Author</th>
                  <th className="py-2.5 px-4 font-semibold">Comment</th>
                  <th className="py-2.5 px-4 font-semibold">In Response To</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Submitted On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f1]">
                {loading ? (
                  <tr><td colSpan={4} className="py-8 text-center text-xs text-[#646970]">Loading comments...</td></tr>
                ) : comments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-xs text-[#646970]">
                      <MessageSquare className="w-6 h-6 mx-auto mb-2 opacity-40" />
                      No comments found in this view.
                    </td>
                  </tr>
                ) : (
                  comments.map((c) => (
                    <tr key={c.id} className={c.status === 'pending' ? 'bg-[#fcf9e8]/70' : 'bg-white'}>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <p className="font-semibold text-[#1d2327]">
                          {c.authorName}
                          {c.isAdminReply && <span className="ml-1.5 text-[10px] font-medium text-[#2271b1]">(Admin)</span>}
                        </p>
                        <p className="text-[11px] text-[#646970]">{c.authorEmail}</p>
                        <p className="text-[10px] uppercase font-mono mt-1 text-[#50575e]">{c.status}</p>
                      </td>
                      <td className="py-3 px-4 align-top max-w-md">
                        <p className="text-[13px] text-[#2c3338] whitespace-pre-line">{c.content}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          {c.status !== 'approved' && (
                            <button type="button" onClick={() => handleModerate(c.id, 'approved')} className="inline-flex items-center gap-0.5 text-[#007017] hover:underline cursor-pointer">
                              <Check className="w-3 h-3" /> Approve
                            </button>
                          )}
                          {c.status === 'approved' && (
                            <button type="button" onClick={() => handleModerate(c.id, 'pending')} className="text-[#996800] hover:underline cursor-pointer">
                              Unapprove
                            </button>
                          )}
                          <span className="text-[#c3c4c7]">|</span>
                          <button type="button" onClick={() => { setReplyingId(replyingId === c.id ? null : c.id); setReplyText(''); }} className="inline-flex items-center gap-0.5 text-[#2271b1] hover:underline cursor-pointer">
                            <Reply className="w-3 h-3" /> Reply
                          </button>
                          <span className="text-[#c3c4c7]">|</span>
                          {c.status !== 'spam' && (
                            <button type="button" onClick={() => handleModerate(c.id, 'spam')} className="text-[#b32d2e] hover:underline cursor-pointer">
                              Spam
                            </button>
                          )}
                          <span className="text-[#c3c4c7]">|</span>
                          <button type="button" onClick={() => handleDeleteComment(c.id)} className="inline-flex items-center gap-0.5 text-[#b32d2e] hover:underline cursor-pointer">
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                        {replyingId === c.id && (
                          <form onSubmit={(e) => handleReplySubmit(e, c.id)} className="mt-3 space-y-2 bg-[#f6f7f7] border border-[#c3c4c7] p-3">
                            <textarea
                              rows={2}
                              required
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder={`Reply to ${c.authorName}...`}
                              className="w-full p-2 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                            />
                            <div className="flex gap-2">
                              <button type="submit" className="px-3 py-1 text-xs font-semibold text-white bg-[#2271b1] rounded-[3px] cursor-pointer">Send Reply</button>
                              <button type="button" onClick={() => setReplyingId(null)} className="px-2 py-1 text-xs text-[#50575e] cursor-pointer">Cancel</button>
                            </div>
                          </form>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-xs">
                        {c.articleSlug ? (
                          <button
                            type="button"
                            onClick={() => onNavigatePublic(`/article/${encodeURIComponent(c.articleSlug!)}`)}
                            className="text-[#2271b1] hover:underline text-left cursor-pointer"
                          >
                            {c.articleTitle}
                          </button>
                        ) : (
                          <span className="text-[#646970]">{c.articleTitle}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right font-mono text-xs tabular-nums text-[#50575e] whitespace-nowrap">
                        {formatShortDate(c.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          {loading ? (
            <p className="text-xs text-[#646970]">Loading inbox messages...</p>
          ) : messages.length === 0 ? (
            <div className="bg-white border border-[#c3c4c7] p-10 text-center text-xs text-[#646970]">
              No contact form submissions yet.
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`bg-white border border-[#c3c4c7] p-4 space-y-2 ${!msg.read ? 'border-l-4 border-l-[#2271b1]' : ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#1d2327]">{msg.subject}</p>
                    <p className="text-xs text-[#646970]">{msg.name} · {msg.email} · {formatShortDate(msg.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {!msg.read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.markMessageRead(msg.id, true);
                          loadMessages();
                          onChanged?.();
                        }}
                        className="inline-flex items-center gap-1 text-[#2271b1] hover:underline cursor-pointer"
                      >
                        <MailOpen className="w-3.5 h-3.5" /> Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteMessage(msg.id);
                        loadMessages();
                        onChanged?.();
                      }}
                      className="text-[#b32d2e] hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#2c3338] whitespace-pre-line pt-2 border-t border-[#f0f0f1]">{msg.message}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
