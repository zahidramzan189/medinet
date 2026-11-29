import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
export default function NotFound() {
  return <main className="grid min-h-screen place-items-center"><EmptyState art="search" title="Page not found" body="The page you're looking for doesn't exist or has moved." action={<LinkButton href="/">Back home</LinkButton>} /></main>;
}
