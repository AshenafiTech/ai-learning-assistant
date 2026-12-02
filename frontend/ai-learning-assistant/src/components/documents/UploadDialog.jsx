import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { FileText, UploadCloud, X } from "lucide-react";

import documentService, { MAX_UPLOAD_BYTES, isPdfFile } from "../../services/documentService";
import { queryKeys } from "../../lib/queryClient";
import { formatBytes } from "../../lib/format";
import { cn } from "../../lib/cn";
import { Button, Dialog, Field, Progress, Spinner } from "../ui";

// "Lecture_3-processes.pdf" -> "Lecture 3 processes"
const titleFromFileName = (name = "") =>
  name
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Upload a PDF: pick or drop a file, confirm the title, then the file goes straight to
 * Vercel Blob (progress bar) and the API extracts its text ("Processing…").
 * On success the user lands on the new document.
 */
const UploadDialog = ({ open, onClose }) => {
  const { t } = useTranslation("documents");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [autoTitle, setAutoTitle] = useState("");
  const [fileError, setFileError] = useState("");
  const [titleError, setTitleError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);

  const reset = () => {
    setFile(null);
    setTitle("");
    setAutoTitle("");
    setFileError("");
    setTitleError("");
    setDragging(false);
    setProgress(0);
  };

  const upload = useMutation({
    mutationFn: ({ file: selected, title: name }) => documentService.uploadDocument(selected, name, setProgress),
    onSuccess: (res) => {
      const doc = res?.data;
      queryClient.invalidateQueries({ queryKey: queryKeys.documents });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      if (doc?.status === "failed") toast(t("upload.warningFailed"), { icon: "⚠️" });
      else toast.success(t("upload.success", { title: doc?.title || title }));
      reset();
      onClose();
      if (doc?._id) navigate(`/documents/${doc._id}`);
    },
    onError: (error) => {
      setProgress(0);
      toast.error(error?.message || t("upload.errors.failed"));
    },
  });

  const busy = upload.isPending;
  const processing = busy && progress >= 100;

  const chooseFile = (selected) => {
    if (!selected) return;
    if (!isPdfFile(selected)) {
      setFileError(t("upload.errors.notPdf"));
      return;
    }
    if (selected.size > MAX_UPLOAD_BYTES) {
      setFileError(
        t("upload.errors.tooLarge", {
          name: selected.name,
          size: formatBytes(selected.size),
          max: formatBytes(MAX_UPLOAD_BYTES),
        })
      );
      return;
    }
    setFileError("");
    setFile(selected);
    // Fill the title from the file name unless the user already typed their own
    const suggested = titleFromFileName(selected.name);
    if (!title.trim() || title === autoTitle) {
      setTitle(suggested);
      setTitleError("");
    }
    setAutoTitle(suggested);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (busy) return;
    let valid = true;
    if (!file) {
      setFileError(t("upload.errors.noFile"));
      valid = false;
    }
    if (!title.trim()) {
      setTitleError(t("upload.errors.noTitle"));
      valid = false;
    }
    if (!valid) return;
    setProgress(0);
    upload.mutate({ file, title: title.trim() });
  };

  const handleClose = () => {
    if (busy) return;
    reset();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={t("upload.title")}
      description={t("upload.description")}
      dismissible={!busy}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <span className="mb-1.5 block text-sm font-medium text-fg">{t("upload.fileLabel")}</span>
          {file ? (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-2 p-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                <FileText className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{file.name}</p>
                <p className="text-xs text-subtle">{formatBytes(file.size)}</p>
              </div>
              {!busy && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("upload.removeFile")}
                  onClick={() => {
                    setFile(null);
                    if (title === autoTitle) setTitle("");
                  }}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                chooseFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
                dragging ? "border-primary bg-primary-soft" : "border-border-strong bg-surface-2/50",
                fileError && "border-danger"
              )}
            >
              <UploadCloud className="mb-3 size-8 text-subtle" aria-hidden="true" />
              <p className="text-sm font-medium text-fg">
                {dragging ? t("upload.dropActive") : t("upload.dropTitle")}
              </p>
              <p className="mt-1 text-xs text-subtle">
                {t("upload.dropHint", { size: formatBytes(MAX_UPLOAD_BYTES) })}
              </p>
              <Button variant="secondary" size="sm" className="mt-4" onClick={() => inputRef.current?.click()}>
                {t("upload.browse")}
              </Button>
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label={t("upload.fileLabel")}
            onChange={(e) => {
              chooseFile(e.target.files?.[0]);
              e.target.value = ""; // allow choosing the same file again
            }}
          />
          {fileError && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
              {fileError}
            </p>
          )}
        </div>

        <Field
          label={t("upload.titleLabel")}
          placeholder={t("upload.titlePlaceholder")}
          hint={t("upload.titleHint")}
          error={titleError}
          value={title}
          maxLength={200}
          disabled={busy}
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) setTitleError("");
          }}
        />

        {busy && (
          <div className="space-y-2 rounded-lg border border-border bg-surface-2/60 p-3" aria-live="polite">
            {processing ? (
              <div className="flex items-start gap-3">
                <Spinner size="sm" label="" className="mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-fg">{t("upload.processing")}</p>
                  <p className="text-xs text-subtle">{t("upload.processingHint")}</p>
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm font-medium text-fg">{t("upload.uploading", { percent: progress })}</p>
                <Progress value={progress} label={t("upload.uploading", { percent: progress })} />
              </>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={handleClose} disabled={busy}>
            {t("common:actions.cancel")}
          </Button>
          <Button type="submit" loading={busy} leftIcon={UploadCloud}>
            {t("upload.submit")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

export default UploadDialog;
