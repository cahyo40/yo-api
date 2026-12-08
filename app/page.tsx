import { defaultTargetLanguages } from "quicktype-core";
import { Workspace } from "@/components/workspace";

export default function HomePage() {
  const languageCount = defaultTargetLanguages.length;

  return <Workspace languageCount={languageCount} />;
}
