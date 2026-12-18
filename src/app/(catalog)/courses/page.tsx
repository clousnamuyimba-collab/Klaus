import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { CourseCard } from "@/components/catalog/course-card";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { CatalogPagination, CatalogSort } from "@/components/catalog/catalog-toolbar";
import { CatalogResults, CatalogTransitionProvider } from "@/components/catalog/catalog-transition";
import { getCatalogCategories, searchCourses } from "@/server/queries/courses";
import { parseCatalogFilters } from "@/lib/validations/catalog";

export const metadata: Metadata = {
  title: "Explore courses",
  description: "Browse courses by category, level, duration and rating.",
};

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CoursesPage({ searchParams }: PageProps) {
  const filters = parseCatalogFilters(await searchParams);
  const [{ courses, total, page, pageCount }, categories] = await Promise.all([
    searchCourses(filters),
    getCatalogCategories(),
  ]);

  return (
    <CatalogTransitionProvider>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight">{filters.q ? `Results for “${filters.q}”` : "Explore courses"}</h1>
          <p className="mt-1 text-muted-foreground">Learn from expert instructors at your own pace.</p>
        </div>

        <div className="flex gap-8">
          <CatalogFilters categories={categories} />

          <section className="min-w-0 flex-1" aria-label="Course results">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {total} {total === 1 ? "course" : "courses"}
              </p>
              <CatalogSort />
            </div>

            <CatalogResults>
              {courses.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {courses.map((course) => (
                    <CourseCard key={course.id} course={course} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
                  <SearchX className="size-10 text-muted-foreground" />
                  <p className="font-medium">No courses match your filters</p>
                  <p className="text-sm text-muted-foreground">Try removing a filter or searching for something broader.</p>
                </div>
              )}
              <CatalogPagination page={page} pageCount={pageCount} />
            </CatalogResults>
          </section>
        </div>
      </div>
    </CatalogTransitionProvider>
  );
}
