import type { Metadata } from "next";
import { Studio } from "@/components/studio";

export const metadata: Metadata = { title: "Studio" };

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ experiment?: string | string[] }> }) {
  const { experiment } = await searchParams;
  const id = typeof experiment === "string" ? experiment : null;
  return <Studio key={id} experimentId={id} />;
}
