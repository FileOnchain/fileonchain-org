import type { Metadata } from "next";
import { LearnArticle, learnMetadata, learnStaticParams } from "@/components/learn/LearnArticle";

/** Every page is prerendered from `content/glossary`; an unknown slug is a 404. */
export const dynamicParams = false;

export const generateStaticParams = () => learnStaticParams("glossary");

interface TermPageProps {
  params: Promise<{ slug: string }>;
}

export const generateMetadata = async ({ params }: TermPageProps): Promise<Metadata> =>
  learnMetadata("glossary", (await params).slug);

export default async function TermPage({ params }: TermPageProps) {
  return <LearnArticle kind="glossary" slug={(await params).slug} />;
}
