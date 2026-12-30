import { loadMarkdownPages } from "@/lib/markdown";
import { siteConfig } from "@/lib/site";

/**
 * `/<kind>/<slug>.md`: a content page as Markdown, see `lib/markdown.ts`.
 * The canonical header names the HTML page, so search engines keep one
 * address per page.
 */
export const dynamic = "force-static";
export const dynamicParams = false;

interface MarkdownRouteContext {
  params: Promise<{ kind: string; slug: string }>;
}

export async function generateStaticParams(): Promise<{ kind: string; slug: string }[]> {
  return (await loadMarkdownPages()).map(({ path }) => {
    const [, kind, slug] = path.split("/");
    return { kind, slug };
  });
}

export async function GET(_request: Request, { params }: MarkdownRouteContext): Promise<Response> {
  const { kind, slug } = await params;
  const page = (await loadMarkdownPages()).find(({ path }) => path === `/${kind}/${slug}`);
  if (!page) return new Response("Not found", { status: 404 });
  return new Response(page.markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Link: `<${siteConfig.url}${page.path}>; rel="canonical"`,
    },
  });
}
