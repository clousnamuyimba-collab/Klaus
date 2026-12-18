import { parseYouTubeId, youTubeEmbedUrl } from "@/lib/youtube";

/** A picture or a YouTube clip attached to an exam question. */
export function QuestionMedia({ url }: { url: string }) {
  const yt = parseYouTubeId(url);
  if (yt) {
    return (
      <iframe src={youTubeEmbedUrl(yt)} title="Question video" className="aspect-video w-full rounded-lg" allow="encrypted-media; picture-in-picture" allowFullScreen />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Question illustration" className="max-h-80 rounded-lg border object-contain" />;
}
