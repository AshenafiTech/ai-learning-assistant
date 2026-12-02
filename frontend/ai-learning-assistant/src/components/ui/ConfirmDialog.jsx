import React from "react";
import { useTranslation } from "react-i18next";
import Dialog from "./Dialog";
import Button from "./Button";

/**
 * Confirmation dialog for destructive or important actions.
 * `children` can add extra content (e.g. a password field) above the buttons.
 */
const ConfirmDialog = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  loading = false,
  confirmDisabled = false,
  children,
}) => {
  const { t } = useTranslation("common");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      dismissible={!loading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading} data-autofocus>
            {cancelLabel || t("actions.cancel")}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={loading}
            disabled={confirmDisabled}
          >
            {confirmLabel || t("actions.confirm")}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
};

export default ConfirmDialog;
