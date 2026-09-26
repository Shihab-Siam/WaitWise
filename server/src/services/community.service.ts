import { db } from "../prisma/db.ts";
import { broadcastPostUpdate, broadcastFeedNewPost } from "../socket/index.ts";

async function reactionCountsForPost(postId: number) {
  const all = await db.orm.public.Reaction.all();
  const forPost = all.filter((r) => r.postId === postId);
  return {
    likes: forPost.filter((r) => r.type === "LIKE").length,
    dislikes: forPost.filter((r) => r.type === "DISLIKE").length,
  };
}

async function reactionCountsForComment(commentId: number) {
  const all = await db.orm.public.Reaction.all();
  const forComment = all.filter((r) => r.commentId === commentId);
  return {
    likes: forComment.filter((r) => r.type === "LIKE").length,
    dislikes: forComment.filter((r) => r.type === "DISLIKE").length,
  };
}

async function ratingStatsForPost(postId: number) {
  const all = await db.orm.public.Rating.all();
  const forPost = all.filter((r) => r.postId === postId);
  const count = forPost.length;
  const avg =
    count === 0 ? 0 : forPost.reduce((sum, r) => sum + r.score, 0) / count;
  return { average: Math.round(avg * 10) / 10, count };
}

export async function createPost(authorId: number, content: string) {
  if (content.trim().length < 1) {
    throw Object.assign(new Error("Post cannot be empty"), { status: 400 });
  }

  const post = await db.orm.public.Post.create({
    authorId,
    content: content.trim(),
  });

  const author = await db.orm.public.User.where({ id: authorId }).first();

  const payload = {
    id: post.id,
    authorId,
    content: post.content,
    createdAt: post.createdAt,
    author: author
      ? { id: author.id, name: author.name, username: author.username }
      : null,
    likes: 0,
    dislikes: 0,
    rating: { average: 0, count: 0 },
  };

  broadcastFeedNewPost(payload);

  return payload;
}

export async function listPosts(page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const all = await db.orm.public.Post.orderBy((p) => p.createdAt.desc()).all();

  const total = all.length;
  const slice = all.slice(skip, skip + limit);

  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  const data = await Promise.all(
    slice.map(async (p) => {
      const counts = await reactionCountsForPost(p.id);
      const rating = await ratingStatsForPost(p.id);
      const author = userMap.get(p.authorId);
      return {
        id: p.id,
        content: p.content,
        createdAt: p.createdAt,
        authorId: p.authorId,
        author: author
          ? { id: author.id, name: author.name, username: author.username }
          : null,
        likes: counts.likes,
        dislikes: counts.dislikes,
        rating,
      };
    })
  );

  return { data, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function getPost(postId: number) {
  const post = await db.orm.public.Post.where({ id: postId }).first();
  if (!post) throw Object.assign(new Error("Post not found"), { status: 404 });

  const author = await db.orm.public.User.where({ id: post.authorId }).first();
  const counts = await reactionCountsForPost(post.id);
  const rating = await ratingStatsForPost(post.id);

  const allComments = await db.orm.public.Comment.all();
  const comments = allComments
    .filter((c) => c.postId === postId)
    .sort(
      (a, b) =>
        new Date((a.createdAt as any).epochMilliseconds).getTime() -
        new Date((b.createdAt as any).epochMilliseconds).getTime()
    );

  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  const commentsWithCounts = await Promise.all(
    comments.map(async (c) => {
      const cc = await reactionCountsForComment(c.id);
      const u = userMap.get(c.authorId);
      return {
        id: c.id,
        postId: c.postId,
        content: c.content,
        createdAt: c.createdAt,
        authorId: c.authorId,
        author: u ? { id: u.id, name: u.name, username: u.username } : null,
        likes: cc.likes,
        dislikes: cc.dislikes,
      };
    })
  );

  return {
    id: post.id,
    content: post.content,
    createdAt: post.createdAt,
    authorId: post.authorId,
    author: author
      ? { id: author.id, name: author.name, username: author.username }
      : null,
    likes: counts.likes,
    dislikes: counts.dislikes,
    rating,
    comments: commentsWithCounts,
  };
}

export async function addComment(
  userId: number,
  postId: number,
  content: string
) {
  if (content.trim().length < 1) {
    throw Object.assign(new Error("Comment cannot be empty"), { status: 400 });
  }

  const post = await db.orm.public.Post.where({ id: postId }).first();
  if (!post) throw Object.assign(new Error("Post not found"), { status: 404 });

  const comment = await db.orm.public.Comment.create({
    postId,
    authorId: userId,
    content: content.trim(),
  });

  const author = await db.orm.public.User.where({ id: userId }).first();

  const payload = {
    id: comment.id,
    postId,
    content: comment.content,
    createdAt: comment.createdAt,
    authorId: userId,
    author: author
      ? { id: author.id, name: author.name, username: author.username }
      : null,
    likes: 0,
    dislikes: 0,
  };

  broadcastPostUpdate(postId, { kind: "new-comment", postId, comment: payload });

  return payload;
}

export async function toggleReaction(
  userId: number,
  input: { postId?: number; commentId?: number; type: "LIKE" | "DISLIKE" }
) {
  const hasPost = typeof input.postId === "number";
  const hasComment = typeof input.commentId === "number";

  if (hasPost === hasComment) {
    throw Object.assign(
      new Error("Reaction must target exactly one of postId or commentId"),
      { status: 400 }
    );
  }

  const all = await db.orm.public.Reaction.all();
  const existing = all.find(
    (r) =>
      r.userId === userId &&
      ((input.postId && r.postId === input.postId) ||
        (input.commentId && r.commentId === input.commentId))
  );

  if (existing && existing.type === input.type) {
    await db.orm.public.Reaction.where({ id: existing.id }).delete();
  } else if (existing) {
    await db.orm.public.Reaction
      .where({ id: existing.id })
      .update({ type: input.type });
  } else {
    await db.orm.public.Reaction.create({
      userId,
      postId: input.postId ?? null,
      commentId: input.commentId ?? null,
      type: input.type,
    });
  }

  if (input.postId) {
    const counts = await reactionCountsForPost(input.postId);
    broadcastPostUpdate(input.postId, {
      kind: "post-reactions",
      postId: input.postId,
      likes: counts.likes,
      dislikes: counts.dislikes,
    });
    return counts;
  } else {
    const counts = await reactionCountsForComment(input.commentId!);
    const comment = await db.orm.public.Comment
      .where({ id: input.commentId })
      .first();
    if (comment) {
      broadcastPostUpdate(comment.postId, {
        kind: "comment-reactions",
        postId: comment.postId,
        commentId: input.commentId,
        likes: counts.likes,
        dislikes: counts.dislikes,
      });
    }
    return counts;
  }
}

export async function ratePost(userId: number, postId: number, score: number) {
  if (score < 1 || score > 5) {
    throw Object.assign(new Error("Score must be between 1 and 5"), { status: 400 });
  }

  const post = await db.orm.public.Post.where({ id: postId }).first();
  if (!post) throw Object.assign(new Error("Post not found"), { status: 404 });

  const all = await db.orm.public.Rating.all();
  const existing = all.find((r) => r.userId === userId && r.postId === postId);

  if (existing) {
    await db.orm.public.Rating.where({ id: existing.id }).update({ score });
  } else {
    await db.orm.public.Rating.create({ userId, postId, score });
  }

  const stats = await ratingStatsForPost(postId);
  broadcastPostUpdate(postId, {
    kind: "post-rating",
    postId,
    rating: stats,
  });

  return stats;
}
