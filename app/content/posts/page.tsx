import React from 'react';
import { PenTool } from 'lucide-react';
import SectionHeading from '@/src/frameworks/react/components/ui/SectionHeading';
import ContentList from '@/src/frameworks/react/components/content/ContentList';
import type { ContentCardItem } from '@/lib/content/listing';
import { compareCardItems, getLegacyCardItems, getSectionCardItems } from '@/lib/content/listing';
import ResponsiveImage from '@/src/frameworks/react/components/image/ResponsiveImage';
import { mediaCatalog } from '@/src/media/catalog';


// Legacy HTML posts (lib/content/legacy.ts) and Markdown posts
// (app/content/posts/*.md, drafts included with a Draft badge), newest first.
function getAllPosts(): ContentCardItem[] {
  return [...getSectionCardItems('posts'), ...getLegacyCardItems('posts')].sort(compareCardItems);
}

export default function NotesIndexPage() {
  const posts = getAllPosts();
  const drafts = posts.filter((post) => post.isDraft).length;

  return (
    <div className="space-y-10 animate-in fade-in duration-500">
      <div className="flex justify-center mb-8">
        <div className="relative w-full max-w-2xl aspect-square rounded-2xl overflow-hidden shadow-2xl border border-white/20">
          <ResponsiveImage
            image={mediaCatalog['posts-hero']}
            className="object-cover w-full h-full hover:scale-105 transition-transform duration-700"
          />
        </div>
      </div>
        
      {/* Header Section */}
      <div className="text-center mb-12">
          <h1 className="text-4xl font-display font-bold text-slate-900 dark:text-white">Notes & Thoughts</h1>
          <p className="text-slate-600 dark:text-slate-400 mt-2">
            A collection of articles on Reinforcement Learning, Math, and Engineering.
          </p>
      </div>

      {/* Posts Grid */}
      <section>
          <SectionHeading title={`All Posts (${posts.length})`} icon={<PenTool className="text-purple-500" />} />
          
          {drafts > 0 ? (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
              {drafts} {drafts === 1 ? 'post is a draft' : 'posts are drafts'} pending author review.
            </p>
          ) : null}
          <ContentList items={posts} empty={<p className="py-12 text-center text-slate-500">No posts yet.</p>} />
      </section>
    </div>
  );
}