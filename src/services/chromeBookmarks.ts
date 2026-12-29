import type { ChromeBookmarkNode } from './storage';

export interface FlatBookmark {
  id: string;
  title: string;
  url: string;
  folder: string;
}

declare const chrome:
  | {
      bookmarks?: {
        getTree: (cb: (nodes: ChromeBookmarkNode[]) => void) => void;
      };
    }
  | undefined;

export function hasChromeBookmarksAPI(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome?.bookmarks?.getTree);
}

export async function getChromeBookmarks(): Promise<FlatBookmark[]> {
  if (!hasChromeBookmarksAPI() || !chrome?.bookmarks) {
    return [];
  }
  return new Promise((resolve) => {
    try {
      chrome.bookmarks!.getTree((nodes) => {
        const list: FlatBookmark[] = [];
        const walk = (items: ChromeBookmarkNode[], folder: string) => {
          for (const item of items) {
            if (item.url) {
              list.push({
                id: item.id,
                title: item.title || item.url,
                url: item.url,
                folder: folder || '书签栏',
              });
            }
            if (item.children) {
              const nextFolder = item.title ? item.title : folder;
              walk(item.children, nextFolder);
            }
          }
        };
        walk(nodes, '');
        resolve(list);
      });
    } catch {
      resolve([]);
    }
  });
}
