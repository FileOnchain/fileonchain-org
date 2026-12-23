import type { Metadata } from "next";
import { LearnArticle, learnMetadata, learnStaticParams } from "@/components/learn/LearnArticle";

/** Every page is prerendered from `content/compare`; an unknown slug is a 404. */
export const dynamicParams = false;

export const generateStaticParams = () => learnStaticParams("compare");

interface ComparisonPageProps {
  params: Promise<{ slug: string }>;
}

export const generateMetadata = async ({ params }: ComparisonPageProps): Promise<Metadata> =>
  learnMetadata("compare", (await params).slug);

export default async function ComparisonPage({ params }: ComparisonPageProps) {
  return <LearnArticle kind="compare" slug={(await params).slug} />;
}
