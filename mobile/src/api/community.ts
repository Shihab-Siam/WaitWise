import { api } from "./client";

export type Author = { id: number; name: string; username: string };

export type PostSummary = {
  id: number;
  content: string;
  createdAt: string;
  authorId: number;
  author: Author | null;
  likes: number;
  dislikes: number;
  rating: { average: number; count: number };
};

export type CommentItem = {
  id: number;
  postId: number;
  content: string;
  createdAt: string;
  authorId: number;
  author: Author | null;
  likes: number;
  dislikes: number;
};

export type PostDetail = PostSummary & { comments: CommentItem[] };

export async function listPosts(page = 1, limit = 20) {
  const { data } = await api.get(`/api/community/posts?page=${page}&limit=${limit}`);
  return data as { data: PostSummary[]; page: number; totalPages: number };
}

export async function createPost(content: string) {
  const { data } = await api.post(`/api/community/posts`, { content });
  return data.post as PostSummary;
}

export async function getPost(id: number) {
  const { data } = await api.get(`/api/community/posts/${id}`);
  return data.post as PostDetail;
}

export async function addComment(postId: number, content: string) {
  const { data } = await api.post(`/api/community/posts/${postId}/comments`, { content });
  return data.comment as CommentItem;
}

export async function react(input: { postId?: number; commentId?: number; type: "LIKE" | "DISLIKE" }) {
  const { data } = await api.post(`/api/community/reactions`, input);
  return data as { likes: number; dislikes: number };
}

export async function ratePost(postId: number, score: number) {
  const { data } = await api.post(`/api/community/posts/${postId}/rate`, { score });
  return data as { average: number; count: number };
}
