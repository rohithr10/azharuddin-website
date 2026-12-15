export type CategoryView = {
  id: string;
  name: string;
  slug: string;
  description: string;
  articleCount?: number;
};

export type ArticleView = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  image: string;
  imageAlt: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  seoTitle: string;
  seoDescription: string;
  readingMinutes: number;
  category: CategoryView | null;
};

export type SettingsView = {
  siteName: string;
  siteTagline: string;
  siteDescription: string;
  heroImage: string;
  heroEyebrow: string;
  heroHeading: string;
  heroText: string;
  heroCtaLabel: string;
  heroCtaHref: string;
  heroRailText: string;
  featuredArticleId: string | null;
  philosophyQuote: string;
  aboutEyebrow: string;
  aboutHeading: string;
  aboutText: string;
  aboutCtaLabel: string;
  aboutImage: string;
  footerImage: string;
  footerText: string;
  footerCopyright: string;
  linkedinUrl: string;
  instagramUrl: string;
  emailAddress: string;
};

export type PageSectionView = {
  id: string;
  heading: string;
  body: string;
  image: string;
  link: string;
  meta: string;
};

export type PageView = {
  key: string;
  title: string;
  eyebrow: string;
  intro: string;
  body: string;
  image: string;
  sections: PageSectionView[];
  seoTitle: string;
  seoDescription: string;
};

export type MediaView = {
  id: string;
  url: string;
  /** Smaller copy for grids and galleries. */
  thumbnailUrl: string;
  filename: string;
  originalName: string;
  title: string;
  alt: string;
  purpose: string;
  width: number;
  height: number;
  size: number;
  storage: 'db' | 's3';
  status: 'active' | 'archived';
  createdAt: string;
};

export type MediaListResult = {
  items: MediaView[];
  total: number;
  page: number;
  pages: number;
};

export type JourneyPhoto = {
  /** The media library record this photograph is — there is no copy of it. */
  id: string;
  /** Full-size address, /api/media/<id>.webp */
  image: string;
  /** Same address with ?size=thumb, used by the grid. */
  thumbnailUrl: string;
  alt: string;
  /** Optional caption, edited in the media library. */
  title: string;
  width: number;
  height: number;
};

export type JourneyPhotoList = {
  photos: JourneyPhoto[];
  total: number;
  page: number;
  pages: number;
};

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  redirectTo?: string;
};
