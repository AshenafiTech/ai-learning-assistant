import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { FileText, Search, Upload } from "lucide-react";

import documentService from "../../services/documentService";
import { queryKeys } from "../../lib/queryClient";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Skeleton,
} from "../../components/ui";
import DocumentCard from "../../components/documents/DocumentCard";
import UploadDialog from "../../components/documents/UploadDialog";

const SORTERS = {
  newest: (a, b) => new Date(b.uploadDate || b.createdAt || 0) - new Date(a.uploadDate || a.createdAt || 0),
  recent: (a, b) => new Date(b.lastAccessed || 0) - new Date(a.lastAccessed || 0),
  title: (a, b) => (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" }),
};

const GridSkeleton = () => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
    {Array.from({ length: 6 }, (_, i) => (
      <Skeleton key={i} className="h-44" />
    ))}
  </div>
);

const DocumentListPage = () => {
  const { t } = useTranslation("documents");
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [toDelete, setToDelete] = useState(null);

  const uploadOpen = searchParams.get("upload") === "1";
  const setUploadOpen = (open) => {
    const next = new URLSearchParams(searchParams);
    if (open) next.set("upload", "1");
    else next.delete("upload");
    setSearchParams(next, { replace: true });
  };

  const { data: documents = [], isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.documents,
    queryFn: documentService.getDocuments,
    select: (body) => (Array.isArray(body?.data) ? body.data : []),
  });

  const deleteMutation = useMutation({
    mutationFn: (doc) => documentService.deleteDocument(doc._id),
    onSuccess: () => {
      toast.success(t("delete.success"));
      setToDelete(null);
      // Deleting a document also removes its flashcards and quizzes
      for (const key of [queryKeys.documents, queryKeys.dashboard, queryKeys.flashcardSets, queryKeys.quizzes]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => toast.error(err?.message || t("common:errors.generic")),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents
      .filter((doc) => !q || (doc.title || "").toLowerCase().includes(q))
      .sort(SORTERS[sort]);
  }, [documents, query, sort]);

  const uploadButton = (
    <Button leftIcon={Upload} onClick={() => setUploadOpen(true)}>
      {t("uploadPdf")}
    </Button>
  );

  let content;
  if (isPending) {
    content = <GridSkeleton />;
  } else if (isError) {
    content = <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />;
  } else if (documents.length === 0) {
    content = (
      <EmptyState
        icon={FileText}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Button leftIcon={Upload} onClick={() => setUploadOpen(true)}>
            {t("uploadPdf")}
          </Button>
        }
      />
    );
  } else {
    content = (
      <>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Field
            label={t("search.label")}
            labelHidden
            type="search"
            icon={Search}
            placeholder={t("search.placeholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1"
          />
          <Field
            as="select"
            label={t("sort.label")}
            labelHidden
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="sm:w-52"
          >
            <option value="newest">{t("sort.newest")}</option>
            <option value="recent">{t("sort.recent")}</option>
            <option value="title">{t("sort.title")}</option>
          </Field>
        </div>
        <p className="mb-3 text-xs text-subtle" aria-live="polite">
          {t("count", { count: visible.length })}
        </p>
        {visible.length ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((doc) => (
              <li key={doc._id}>
                <DocumentCard document={doc} onDelete={setToDelete} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Search}
            title={t("noResults.title")}
            description={t("noResults.description", { query: query.trim() })}
            action={
              <Button variant="secondary" onClick={() => setQuery("")}>
                {t("noResults.clear")}
              </Button>
            }
          />
        )}
      </>
    );
  }

  return (
    <div>
      <PageHeader title={t("title")} description={t("description")} actions={uploadButton} />
      {content}

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => !deleteMutation.isPending && setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
        loading={deleteMutation.isPending}
        title={t("delete.title")}
        description={t("delete.description", { title: toDelete?.title || "" })}
        confirmLabel={t("delete.confirm")}
      />
    </div>
  );
};

export default DocumentListPage;
