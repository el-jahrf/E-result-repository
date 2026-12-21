"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import DeleteStudentButton from "./DeleteStudentButton";

type StudentWithEnrollment = Prisma.StudentGetPayload<{
  select: {
    id: true;
    admissionNo: true;
    firstName: true;
    middleName: true;
    lastName: true;
    gender: true;
    isActive: true;
    photoData: true;
    enrollments: {
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ];
      take: 1;
      include: {
        class: true;
        session: true;
      };
    };
  };
}>;

type SchoolClass = Prisma.ClassGetPayload<{}>;

type Props = {
  classes: SchoolClass[];
  stats: {
    total: number;
    active: number;
    inactive: number;
  };
};

type ViewMode = "directory" | "classes";

const INITIAL_LIMIT = 10;
const LOAD_MORE_LIMIT = 5;

const sectionOrder = ["NURSERY", "PRIMARY", "JSS", "SS"];

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function getStudentName(student: StudentWithEnrollment) {
  return [
    student.firstName,
    student.middleName,
    student.lastName,
  ]
    .filter(Boolean)
    .join(" ");
}

function getClassName(schoolClass: SchoolClass) {
  return [
    schoolClass.name,
    schoolClass.arm,
    schoolClass.stream,
  ]
    .filter(Boolean)
    .join(" ");
}

function getClassSortOrder(schoolClass: SchoolClass) {
  const sectionIndex = sectionOrder.indexOf(schoolClass.section);
  return sectionIndex === -1 ? 99 : sectionIndex;
}

function sortClasses(classes: SchoolClass[]) {
  return [...classes].sort((a, b) => {
    const sectionDifference =
      getClassSortOrder(a) - getClassSortOrder(b);

    if (sectionDifference !== 0) {
      return sectionDifference;
    }

    const levelDifference = collator.compare(a.level, b.level);

    if (levelDifference !== 0) {
      return levelDifference;
    }

    return collator.compare(a.name, b.name);
  });
}

export default function StudentsDirectory({
  classes,
  stats,
}: Props) {
  const [view, setView] = useState<ViewMode>("directory");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedClassId, setSelectedClassId] = useState("");

  const [students, setStudents] = useState<
    StudentWithEnrollment[]
  >([]);

  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const nextOffsetRef = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const requestControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const sortedClasses = useMemo(
    () => sortClasses(classes),
    [classes],
  );

  const selectedClass = sortedClasses.find(
    (schoolClass) => schoolClass.id === selectedClassId,
  );

  const currentClassFilter =
    view === "classes" && selectedClassId
      ? selectedClassId
      : classFilter;

  const fetchStudents = useCallback(
    async (reset: boolean) => {
      if (!reset && loadingMoreRef.current) {
        return;
      }

      if (reset) {
        requestControllerRef.current?.abort();

        const controller = new AbortController();
        requestControllerRef.current = controller;

        const requestId = ++requestIdRef.current;

        loadingMoreRef.current = false;

        setLoading(true);
        setLoadingMore(false);
        setError("");

        nextOffsetRef.current = 0;
        hasMoreRef.current = false;
        setHasMore(false);

        const params = new URLSearchParams({
          search: search.trim(),
          classId: currentClassFilter,
          status: statusFilter,
          limit: String(INITIAL_LIMIT),
          offset: "0",
        });

        try {
          const response = await fetch(
            `/api/admin/students/directory?${params.toString()}`,
            {
              method: "GET",
              cache: "no-store",
              signal: controller.signal,
            },
          );

          const data = await response.json();

          if (!response.ok || !data.success) {
            throw new Error(
              data.error || "Failed to load students.",
            );
          }

          if (requestId !== requestIdRef.current) {
            return;
          }

          setStudents(data.students);
          setTotal(data.total);

          nextOffsetRef.current = data.nextOffset;
          hasMoreRef.current = data.hasMore;
          setHasMore(data.hasMore);
        } catch (err) {
          if (
            err instanceof Error &&
            err.name === "AbortError"
          ) {
            return;
          }

          if (requestId === requestIdRef.current) {
            setError(
              err instanceof Error
                ? err.message
                : "Failed to load students.",
            );
          }
        } finally {
          if (requestId === requestIdRef.current) {
            setLoading(false);
          }
        }

        return;
      }

      if (!hasMoreRef.current || loadingMoreRef.current) {
        return;
      }

      loadingMoreRef.current = true;
      setLoadingMore(true);
      setError("");

      const controller = new AbortController();
      requestControllerRef.current = controller;

      const requestId = requestIdRef.current;

      const params = new URLSearchParams({
        search: search.trim(),
        classId: currentClassFilter,
        status: statusFilter,
        limit: String(LOAD_MORE_LIMIT),
        offset: String(nextOffsetRef.current),
      });

      try {
        const response = await fetch(
          `/api/admin/students/directory?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          },
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || "Failed to load more students.",
          );
        }

        if (requestId !== requestIdRef.current) {
          return;
        }

        setStudents((previous) => [
          ...previous,
          ...data.students,
        ]);

        setTotal(data.total);

        nextOffsetRef.current = data.nextOffset;
        hasMoreRef.current = data.hasMore;
        setHasMore(data.hasMore);
      } catch (err) {
        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        if (requestId === requestIdRef.current) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load more students.",
          );
        }
      } finally {
        if (requestId === requestIdRef.current) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        }
      }
    },
    [search, currentClassFilter, statusFilter],
  );

  // Fetch only when the actual search/filter parameters change.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchStudents(true);
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [fetchStudents]);

  // Abort outstanding requests when the component unmounts.
  useEffect(() => {
    return () => {
      requestControllerRef.current?.abort();
    };
  }, []);

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) =>
      collator.compare(a.admissionNo, b.admissionNo),
    );
  }, [students]);

  function handleScroll() {
    const container = scrollContainerRef.current;

    if (
      !container ||
      loadingMoreRef.current ||
      !hasMoreRef.current
    ) {
      return;
    }

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    if (distanceFromBottom < 120) {
      void fetchStudents(false);
    }
  }

  function changeView(nextView: ViewMode) {
    setView(nextView);
    setSearch("");
    setClassFilter("ALL");
    setStatusFilter("ALL");
    setSelectedClassId("");
  }

  function openClass(classId: string) {
    setSelectedClassId(classId);
    setSearch("");
    setStatusFilter("ALL");
  }

  function returnToClasses() {
    setSelectedClassId("");
    setSearch("");
    setStatusFilter("ALL");
  }

  function clearFilters() {
    setSearch("");
    setClassFilter("ALL");
    setStatusFilter("ALL");
  }

  function renderLoading() {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center">
        <p className="text-sm font-medium text-muted">
          Loading students...
        </p>
      </div>
    );
  }

  function renderError() {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-semibold text-primary">
          Unable to load students
        </p>

        <p className="text-sm text-muted">{error}</p>

        <button
          type="button"
          onClick={() => void fetchStudents(true)}
          className="school-button rounded-lg px-4 py-2 text-sm font-semibold"
        >
          Try Again
        </button>
      </div>
    );
  }

  function renderEmpty(message: string) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center">
        <div>
          <p className="font-semibold text-primary">
            No students found
          </p>

          <p className="mt-1 text-sm text-muted">
            {message}
          </p>
        </div>
      </div>
    );
  }

  function renderPaginationFooter() {
    return (
      <>
        {loadingMore && (
          <div className="border-t border-school px-4 py-4 text-center text-sm text-muted">
            Loading 5 more students...
          </div>
        )}

        {error && students.length > 0 && (
          <div className="border-t border-school px-4 py-3 text-center text-sm text-red-600">
            {error}

            <button
              type="button"
              onClick={() => void fetchStudents(false)}
              className="ml-2 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {!hasMore && students.length > 0 && !loading && (
          <div className="border-t border-school px-4 py-3 text-center text-xs text-muted">
            All matching students have been loaded.
          </div>
        )}
      </>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:px-8">
      {/* Statistics */}
      <div className="grid gap-5 md:grid-cols-3">
        {[
          {
            label: "Total Students",
            value: stats.total,
            description: "All registered students",
          },
          {
            label: "Active Students",
            value: stats.active,
            description: "Currently active students",
          },
          {
            label: "Inactive Students",
            value: stats.inactive,
            description: "Currently inactive students",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-school bg-surface p-6 shadow-sm"
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              {item.label}
            </p>

            <p className="mt-3 text-3xl font-bold text-primary">
              {item.value.toLocaleString()}
            </p>

            <p className="mt-2 text-xs text-muted">
              {item.description}
            </p>
          </div>
        ))}
      </div>

      {/* Main directory */}
      <div className="mt-7 overflow-hidden rounded-2xl border border-school bg-surface shadow-sm">
        <div className="border-b border-school px-6 py-5">
          <h3 className="text-base font-bold text-primary">
            Student Directory
          </h3>

          <p className="mt-1 text-sm text-muted">
            View, search and manage registered students.
          </p>
        </div>

        {/* Navigation tabs */}
        <div className="flex flex-wrap gap-2 border-b border-school px-6 py-4">
          <button
            type="button"
            onClick={() => changeView("directory")}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              view === "directory"
                ? "school-button shadow-sm"
                : "bg-school text-secondary hover:text-primary"
            }`}
          >
            All Students
          </button>

          <button
            type="button"
            onClick={() => changeView("classes")}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              view === "classes"
                ? "school-button shadow-sm"
                : "bg-school text-secondary hover:text-primary"
            }`}
          >
            Students by Class
          </button>
        </div>

        {/* All students */}
        {view === "directory" && (
          <div className="p-6">
            <div className="mb-5">
              <p className="text-sm text-muted">
                All registered students, arranged by admission number.
              </p>
            </div>

            <div className="mb-5 grid gap-3 md:grid-cols-3">
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or admission number..."
                className="school-input w-full rounded-lg px-4 py-3 text-sm outline-none"
              />

              <select
                value={classFilter}
                onChange={(event) =>
                  setClassFilter(event.target.value)
                }
                className="school-input w-full rounded-lg px-4 py-3 text-sm outline-none"
              >
                <option value="ALL">All Classes</option>
                <option value="NOT_ENROLLED">Not Enrolled</option>

                {sortedClasses.map((schoolClass) => (
                  <option
                    key={schoolClass.id}
                    value={schoolClass.id}
                  >
                    {getClassName(schoolClass)}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value)
                }
                className="school-input w-full rounded-lg px-4 py-3 text-sm outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Students</option>
                <option value="INACTIVE">Inactive Students</option>
              </select>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">
                Showing{" "}
                <span className="font-bold text-primary">
                  {students.length}
                </span>{" "}
                of {total.toLocaleString()} students

                {loading && students.length > 0 && (
                  <span className="ml-2 text-xs text-muted">
                    Updating...
                  </span>
                )}
              </p>

              {(search ||
                classFilter !== "ALL" ||
                statusFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-sm font-semibold text-secondary hover:text-primary"
                >
                  Clear filters
                </button>
              )}
            </div>

            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="h-[520px] overflow-auto rounded-xl border border-school"
            >
              {loading && students.length === 0 ? (
                renderLoading()
              ) : error && students.length === 0 ? (
                renderError()
              ) : sortedStudents.length === 0 ? (
                renderEmpty("Try changing your search or filters.")
              ) : (
                <>
                  <table className="min-w-full">
                    <thead className="sticky top-0 z-10 bg-school">
                      <tr className="border-b border-school">
                        {[
                          "Admission No.",
                          "Student",
                          "Gender",
                          "Class",
                          "Status",
                          "Action",
                        ].map((heading, index) => (
                          <th
                            key={heading}
                            className={`whitespace-nowrap px-6 py-3 text-xs font-bold uppercase tracking-[0.08em] text-muted ${
                              index === 5 ? "text-right" : "text-left"
                            }`}
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="bg-surface">
                      {sortedStudents.map((student) => {
                        const enrollment = student.enrollments[0];
                        const studentName = getStudentName(student);

                        return (
                          <tr
                            key={student.id}
                            className="border-b border-school transition hover:bg-school"
                          >
                            <td className="whitespace-nowrap px-6 py-4 text-sm font-semibold text-primary">
                              {student.admissionNo}
                            </td>

                            <td className="whitespace-nowrap px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-school text-xs font-semibold text-muted">
                                  {student.photoData ? (
                                    <img
                                      src={student.photoData}
                                      alt={studentName}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    `${student.firstName.charAt(0).toUpperCase()}${student.lastName.charAt(0).toUpperCase()}`
                                  )}
                                </div>

                                <p className="text-sm font-semibold text-primary">
                                  {studentName}
                                </p>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-6 py-4 text-sm text-secondary">
                              {student.gender === "MALE"
                                ? "Male"
                                : "Female"}
                            </td>

                            <td className="whitespace-nowrap px-6 py-4 text-sm text-secondary">
                              {enrollment ? (
                                getClassName(enrollment.class)
                              ) : (
                                <span className="text-muted">
                                  Not enrolled
                                </span>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-6 py-4">
                              {student.isActive ? (
                                <span className="inline-flex rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-white">
                                  Active
                                </span>
                              ) : (
                                <span className="inline-flex rounded-full bg-school px-2.5 py-1 text-xs font-semibold text-muted">
                                  Inactive
                                </span>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-6 py-4">
                              <div className="flex items-center justify-end gap-3">
                                <Link
                                  href={`/admin/students/${student.id}`}
                                  className="text-sm font-semibold text-secondary hover:text-primary"
                                >
                                  View
                                </Link>

                                <Link
                                  href={`/admin/students/${student.id}/edit`}
                                  className="text-sm font-semibold text-secondary hover:text-primary"
                                >
                                  Edit
                                </Link>

                                {!enrollment && (
                                  <Link
                                    href="/admin/enrollments/new"
                                    className="text-sm font-semibold text-secondary hover:text-primary"
                                  >
                                    Enroll
                                  </Link>
                                )}

                                <DeleteStudentButton
                                  studentId={student.id}
                                  studentName={studentName}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {renderPaginationFooter()}
                </>
              )}
            </div>
          </div>
        )}

        {/* Students by class */}
        {view === "classes" && (
          <div className="p-6">
            {!selectedClass ? (
              <>
                <div className="mb-5">
                  <p className="text-sm text-muted">
                    Select a class to view its registered students.
                  </p>
                </div>

                {sortedClasses.length === 0 ? (
                  <div className="rounded-xl border border-school px-6 py-12 text-center">
                    <p className="text-sm text-muted">
                      No classes have been created yet.
                    </p>
                  </div>
                ) : (
                  <div className="grid max-h-[520px] gap-4 overflow-y-auto p-1 sm:grid-cols-2 lg:grid-cols-3">
                    {sortedClasses.map((schoolClass) => (
                      <button
                        key={schoolClass.id}
                        type="button"
                        onClick={() => openClass(schoolClass.id)}
                        className="group rounded-xl border border-[#C8A878] bg-[#4A2C20] p-5 text-left shadow-md transition duration-200 hover:-translate-y-1 hover:bg-[#5B3829] hover:shadow-lg"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h5 className="font-bold text-[#F7F1E7]">
                              {getClassName(schoolClass)}
                            </h5>

                            <p className="mt-2 text-xs font-medium uppercase tracking-wider text-[#D8B98B]">
                              {schoolClass.section}
                            </p>
                          </div>

                          <span className="flex h-9 min-w-9 items-center justify-center rounded-full border border-[#C8A878] bg-[#F7F1E7] px-2 text-sm font-bold text-[#4A2C20]">
                            →
                          </span>
                        </div>

                        <div className="mt-6 flex items-center justify-between border-t border-[#C8A878]/40 pt-4">
                          <span className="text-sm text-[#F7F1E7]/80">
                            View students
                          </span>

                          <span className="text-sm font-bold text-[#D8B98B] transition group-hover:translate-x-1">
                            Open →
                          </span>
                        </div>

                        {!schoolClass.isActive && (
                          <p className="mt-3 text-xs font-semibold text-[#E6CDAA]">
                            Inactive class
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="mb-5">
                  <button
                    type="button"
                    onClick={returnToClasses}
                    className="mb-4 text-sm font-semibold text-secondary hover:text-primary"
                  >
                    ← Back to Classes
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-lg font-bold text-primary">
                        {getClassName(selectedClass)}
                      </h4>

                      <p className="mt-1 text-sm text-muted">
                        {selectedClass.section} ·{" "}
                        {total.toLocaleString()} students
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mb-5 grid gap-3 md:grid-cols-2">
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search student name or admission number..."
                    className="school-input w-full rounded-lg px-4 py-3 text-sm outline-none"
                  />

                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value)
                    }
                    className="school-input w-full rounded-lg px-4 py-3 text-sm outline-none"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">Active Students</option>
                    <option value="INACTIVE">Inactive Students</option>
                  </select>
                </div>

                <div
                  ref={scrollContainerRef}
                  onScroll={handleScroll}
                  className="h-[520px] overflow-auto rounded-xl border border-school"
                >
                  {loading && students.length === 0 ? (
                    renderLoading()
                  ) : error && students.length === 0 ? (
                    renderError()
                  ) : sortedStudents.length === 0 ? (
                    renderEmpty("There are no students in this class.")
                  ) : (
                    <>
                      <table className="min-w-full">
                        <thead className="sticky top-0 z-10 bg-school">
                          <tr className="border-b border-school">
                            {[
                              "Admission No.",
                              "Student",
                              "Gender",
                              "Status",
                              "Action",
                            ].map((heading, index) => (
                              <th
                                key={heading}
                                className={`whitespace-nowrap px-6 py-3 text-xs font-bold uppercase tracking-[0.08em] text-muted ${
                                  index === 4
                                    ? "text-right"
                                    : "text-left"
                                }`}
                              >
                                {heading}
                              </th>
                            ))}
                          </tr>
                        </thead>

                        <tbody className="bg-surface">
                          {sortedStudents.map((student) => {
                            const studentName = getStudentName(student);

                            return (
                              <tr
                                key={student.id}
                                className="border-b border-school transition hover:bg-school"
                              >
                                <td className="whitespace-nowrap px-6 py-4 text-sm font-semibold text-primary">
                                  {student.admissionNo}
                                </td>

                                <td className="whitespace-nowrap px-6 py-4">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-school text-xs font-semibold text-muted">
                                      {student.photoData ? (
                                        <img
                                          src={student.photoData}
                                          alt={studentName}
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        `${student.firstName.charAt(0).toUpperCase()}${student.lastName.charAt(0).toUpperCase()}`
                                      )}
                                    </div>

                                    <p className="text-sm font-semibold text-primary">
                                      {studentName}
                                    </p>
                                  </div>
                                </td>

                                <td className="whitespace-nowrap px-6 py-4 text-sm text-secondary">
                                  {student.gender === "MALE"
                                    ? "Male"
                                    : "Female"}
                                </td>

                                <td className="whitespace-nowrap px-6 py-4">
                                  {student.isActive ? (
                                    <span className="inline-flex rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-white">
                                      Active
                                    </span>
                                  ) : (
                                    <span className="inline-flex rounded-full bg-school px-2.5 py-1 text-xs font-semibold text-muted">
                                      Inactive
                                    </span>
                                  )}
                                </td>

                                <td className="whitespace-nowrap px-6 py-4">
                                  <div className="flex items-center justify-end gap-3">
                                    <Link
                                      href={`/admin/students/${student.id}`}
                                      className="text-sm font-semibold text-secondary hover:text-primary"
                                    >
                                      View
                                    </Link>

                                    <Link
                                      href={`/admin/students/${student.id}/edit`}
                                      className="text-sm font-semibold text-secondary hover:text-primary"
                                    >
                                      Edit
                                    </Link>

                                    <DeleteStudentButton
                                      studentId={student.id}
                                      studentName={studentName}
                                    />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>

                      {renderPaginationFooter()}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}