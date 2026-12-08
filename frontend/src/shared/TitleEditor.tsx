/*
This file is the name of a project in the top bar of a lab: the student renames the project right there (Enter or
leaving the field saves, Esc cancels).
Edit this file when renaming a project in a lab changes.
*/

import { useState } from "react";
import { postJson } from "./api";
import { t } from "./i18n";
import type { Project } from "./types";

export function TitleEditor({ project, onRenamed }: { project: Project; onRenamed: (title: string) => void }) {
  const [value, setValue] = useState(project.title);
  const [error, setError] = useState("");

  const commit = async () => {
    const title = value.trim();
    if (!title || title === project.title) {
      setValue(project.title);
      return;
    }
    try {
      const data = await postJson<{ title: string }>("/projects/rename", { id: project.id, title });
      onRenamed(data.title);
      setError("");
    } catch (renameError) {
      setValue(project.title);
      setError(renameError instanceof Error ? renameError.message : t("projects.renameFailed"));
    }
  };

  return (
    <input
      className="title-input"
      value={value}
      maxLength={80}
      aria-label={t("projects.titleLabel")}
      title={error || t("lab.titleHint")}
      aria-invalid={error ? true : undefined}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setValue(project.title);
          event.currentTarget.blur();
        }
      }}
    />
  );
}
