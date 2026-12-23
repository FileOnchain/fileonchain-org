import type { Metadata } from "next";
import { LearnArticle, learnMetadata, learnStaticParams } from "@/components/learn/LearnArticle";

/** Every page is prerendered from `content/guides`; an unknown slug is a 404. */
export const dynamicParams = false;

export const generateStaticParams = () => learnStaticParams("guides");

interface GuidePageProps {
  params: Promise<{ slug: string }>;
}

export const generateMetadata = async ({ params }: GuidePageProps): Promise<Metadata> =>
  learnMetadata("guides", (await params).slug);

export default async function GuidePage({ params }: GuidePageProps) {
  return <LearnArticle kind="guides" slug={(await params).slug} />;
}
