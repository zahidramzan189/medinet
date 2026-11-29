import { Suspense } from "react";
import { SearchResultsView } from "@/features/search/SearchResultsView";
export default function Results() { return <Suspense><SearchResultsView basePath="/customer/search/results" /></Suspense>; }
