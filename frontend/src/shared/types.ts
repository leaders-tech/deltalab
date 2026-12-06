/*
This file keeps the shared TypeScript types for users, projects, and API results.
Edit this file when backend JSON shapes change.
Copy a type pattern here when you add another shared API type.
*/

export type User = {
  id: number;
  username: string;
  /** Admin: sees users and reports, marks reports as fixed. */
  is_admin: boolean;
  /** Main admin (the admin accounts "admin" and "dnxsqw"): also gives and takes admin rights and deletes admins. */
  is_owner: boolean;
  /** False for an account made with Google until its owner sets a password in the settings. */
  has_password?: boolean;
  /** The account was made with "Войти через Google". */
  has_google?: boolean;
  created_at: string;
  updated_at: string;
  project_count?: number;
};

export type ProjectSummary = {
  id: number;
  title: string;
  template: string;
  template_name: string;
  created_at: string;
  updated_at: string;
  measurement_count: number;
};

export type Project = Omit<ProjectSummary, "measurement_count"> & {
  state: unknown;
};

export type ApiOk<T> = {
  ok: true;
  data: T;
};

export type ApiFail = {
  ok: false;
  error: {
    code: string;
    message: string;
  };
};

export type ApiResponse<T> = ApiOk<T> | ApiFail;

/** "later" is a report to do later: it is not copied for Claude. */
export type ReportStatus = "new" | "later" | "done";

/** A file attached to a problem report. The bytes are loaded from /api/admin/reports/files/<id>. */
export type ReportFile = {
  id: number;
  filename: string;
  content_type: string;
  size: number;
};

/** One problem report from the landing page, as the admin sees it. */
export type Report = {
  id: number;
  user_id: number | null;
  username: string | null;
  message: string;
  contact: string;
  page: string;
  user_agent: string;
  status: ReportStatus;
  created_at: string;
  files: ReportFile[];
};
