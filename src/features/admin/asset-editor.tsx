"use client";

import { ArrowLeft, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AssetView } from "@/components/assets/asset-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Manifest } from "@/lib/assets/manifest";
import { CATEGORIES_BY_TYPE, CREATION_METHODS, FACETS, FILE_ROLES, AUTO_PREVIEW_BYTES, isImagePath, type FacetKey, type FileRole } from "@/lib/assets/taxonomy";
import { useMessages } from "@/lib/i18n/client";
import { formatBytes, formatDate, label } from "@/lib/utils";
import type { AdminAsset, AdminCollection, AdminVersion } from "@/types/assets";
import { api, guessRole, makePreview, send, uploadFile } from "./api";

const ROLE_LABELS: Record<FileRole, string> = {
  runtime: "Download",
  preview: "Preview",
  creation_resource: "Extra file",
  source: "Source file",
};
const LICENSES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0"];
const FACET_LABELS: Record<FacetKey, string> = { tags: "Tags", themes: "Themes", useCases: "Use cases", capabilities: "Capabilities" };

type Run = (action: () => Promise<AdminAsset | void>, done?: string) => Promise<boolean>;

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t py-6">
    <h2 className="mb-4 text-lg font-semibold">{title}</h2>
    {children}
  </section>
);

function Files({ asset, isDraft, busy, run }: { asset: AdminAsset; isDraft: boolean; busy: boolean; run: Run }) {
  const { id, type } = asset.manifest;
  const [progress, setProgress] = useState("");
  const add = (list: FileList | null) =>
    run(async () => {
      let latest: AdminAsset | undefined;
      try {
        for (const file of [...(list ?? [])]) {
          setProgress(`Uploading ${file.name}`);
          const role = guessRole(type, file.name);
          latest = await uploadFile(id, file.name.replace(/[^A-Za-z0-9._-]+/g, "-"), file, role);
          const needsPreview = role === "runtime" && isImagePath(file.name) && file.size > AUTO_PREVIEW_BYTES;
          if (needsPreview && !latest.files.some((entry) => entry.role === "preview")) {
            const preview = await makePreview(file);
            if (preview) latest = await uploadFile(id, "preview.webp", preview, "preview");
          }
        }
      } finally {
        setProgress("");
      }
      return latest;
    });
  const drop = (event: DragEvent) => {
    event.preventDefault();
    if (isDraft && !busy) void add(event.dataTransfer.files);
  };
  return (
    <Section title="Files">
      {asset.files.length > 0 && (
        <ul className="mb-4 divide-y rounded-lg border text-sm">
          {asset.files.map((file) => {
            const fileUrl = `assets/${id}/files/${file.path}`;
            const canHide = file.role === "source" || file.role === "creation_resource";
            return (
              <li key={file.path} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
                <a href={file.url} className="min-w-40 flex-1 truncate underline-offset-2 hover:underline">
                  {file.path}
                </a>
                <span className="text-muted-foreground">{formatBytes(file.size)}</span>
                {isDraft && file.role !== "manifest" ? (
                  <>
                    <label className="flex h-10 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={file.isPublic}
                        disabled={busy || !canHide}
                        onChange={(event) => void run(() => send("PATCH", fileUrl, { isPublic: event.target.checked }))}
                      />
                      Public
                    </label>
                    <NativeSelect
                      aria-label={`Use of ${file.path}`}
                      value={file.role}
                      disabled={busy}
                      onChange={(event) => void run(() => send("PATCH", fileUrl, { role: event.target.value }))}
                    >
                      {FILE_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </NativeSelect>
                    <Button variant="ghost" className="px-3" disabled={busy} aria-label={`Remove ${file.path}`} onClick={() => void run(() => send("DELETE", fileUrl))}>
                      <Trash2 />
                    </Button>
                  </>
                ) : (
                  <span>{file.isPublic ? "Public" : "Private"}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {isDraft && (
        // Dropping is a shortcut. The file field inside works with keyboard and touch.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <label
          onDragOver={(event) => event.preventDefault()}
          onDrop={drop}
          className="flex h-24 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input text-sm hover:bg-muted has-focus-visible:outline-2"
        >
          <Upload className="size-4" aria-hidden />
          <span role="status">{progress || "Drop files or choose them"}</span>
          <input
            type="file"
            multiple
            aria-label="Add files"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              void add(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      )}
    </Section>
  );
}

const readForm = (manifest: Manifest) => ({
  name: manifest.name,
  description: manifest.description,
  category: manifest.category,
  assetLicense: manifest.assetLicense ?? "",
  licenseNotice: manifest.licenseNotice ?? "",
  creationMethods: manifest.creationMethods ?? [],
  origin: (manifest.provenance?.[0]?.notes as string | undefined) ?? "",
  tool: (manifest.generation?.tool as string | undefined) ?? "",
  prompt: (manifest.generation?.prompt as string | undefined) ?? "",
  publicPrompt: manifest.creationResources?.publicPrompt === true,
  tags: (manifest.tags as string[] | undefined)?.join(", ") ?? "",
  themes: (manifest.themes as string[] | undefined)?.join(", ") ?? "",
  useCases: (manifest.useCases as string[] | undefined)?.join(", ") ?? "",
  capabilities: (manifest.capabilities as string[] | undefined)?.join(", ") ?? "",
});
type Form = ReturnType<typeof readForm>;

/** Only changed fields are sent, so imported records keep details this form does not show. */
function changes(manifest: Manifest, form: Form): Record<string, unknown> {
  const before = readForm(manifest);
  const result: Record<string, unknown> = {};
  const changed = (key: keyof Form) => JSON.stringify(before[key]) !== JSON.stringify(form[key]);
  for (const key of ["name", "description", "category", "creationMethods"] as const) if (changed(key)) result[key] = form[key];
  for (const key of ["assetLicense", "licenseNotice"] as const) if (changed(key)) result[key] = form[key] || null;
  for (const key of Object.keys(FACETS) as FacetKey[]) {
    if (changed(key)) result[key] = form[key].split(",").map((term) => term.trim().toLowerCase().replace(/\s+/g, "-")).filter(Boolean);
  }
  if (changed("origin")) {
    const [first, ...rest] = manifest.provenance ?? [];
    result.provenance = form.origin || first ? [{ type: form.creationMethods[0] ?? "other", ...first, notes: form.origin }, ...rest] : rest;
  }
  if (changed("tool") || changed("prompt")) result.generation = { ...manifest.generation, tool: form.tool || null, prompt: form.prompt || null };
  if (changed("publicPrompt")) result.creationResources = { ...manifest.creationResources, publicPrompt: form.publicPrompt };
  return result;
}

function Details({ asset, form, setForm, isDirty, busy, run }: {
  asset: AdminAsset; form: Form; setForm: (form: Form) => void; isDirty: boolean; busy: boolean; run: Run;
}) {
  const { manifest } = asset;
  const bind = (key: "name" | "description" | "category" | "assetLicense" | "licenseNotice" | "origin" | "tool" | "prompt" | FacetKey) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }),
  });
  const notices = asset.files.filter((file) => file.role === "runtime" && /\.(?:md|txt)$/.test(file.path));
  return (
    <Section title="Details">
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => send("PATCH", `assets/${manifest.id}`, { revision: asset.revision, ...changes(manifest, form) }), "Saved");
        }}
      >
        <Field label="Name">
          <Input required maxLength={120} {...bind("name")} />
        </Field>
        <Field label="Category">
          <NativeSelect {...bind("category")}>
            {CATEGORIES_BY_TYPE[manifest.type].map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Textarea required maxLength={1024} {...bind("description")} />
        </Field>
        <Field label="License">
          <NativeSelect {...bind("assetLicense")}>
            <option value="">Not chosen</option>
            {[...new Set([...LICENSES, ...(form.assetLicense ? [form.assetLicense] : [])])].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </NativeSelect>
        </Field>
        {form.assetLicense !== "" && form.assetLicense !== "CC0-1.0" && (
          <Field label="License notice file">
            <NativeSelect {...bind("licenseNotice")}>
              <option value="">{notices.length > 0 ? "Not chosen" : "Upload LICENSE.md first"}</option>
              {notices.map((file) => (
                <option key={file.path}>{file.path}</option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">How it was made</legend>
          <div className="flex flex-wrap gap-x-5 text-sm">
            {CREATION_METHODS.map((method) => (
              <label key={method} className="flex h-10 items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.creationMethods.includes(method)}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      creationMethods: event.target.checked ? [...form.creationMethods, method] : form.creationMethods.filter((entry) => entry !== method),
                    })
                  }
                />
                {label(method)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Where it came from (public)" className="sm:col-span-2">
          <Textarea {...bind("origin")} />
        </Field>
        <Field label="Tool">
          <Input {...bind("tool")} />
        </Field>
        <Field label="Prompt" className="sm:col-span-2">
          <Textarea {...bind("prompt")} />
        </Field>
        {form.prompt && (
          <label className="flex h-10 items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={form.publicPrompt} onChange={(event) => setForm({ ...form, publicPrompt: event.target.checked })} />
            Publish the prompt and editing steps
          </label>
        )}
        {(Object.keys(FACETS) as FacetKey[]).map((key) => (
          <Field key={key} label={FACET_LABELS[key]}>
            <Input placeholder="rose, white" {...bind(key)} />
          </Field>
        ))}
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy || !isDirty}>
            Save details
          </Button>
        </div>
      </form>
    </Section>
  );
}

function Collections({ asset, busy, run }: { asset: AdminAsset; busy: boolean; run: Run }) {
  const [all, setAll] = useState<AdminCollection[]>([]);
  const [name, setName] = useState("");
  const [terms, setTerms] = useState("");
  const { id } = asset.manifest;
  const current = asset.preview.collections.map((collection) => collection.id);
  const load = () => api<AdminCollection[]>("/api/admin/collections").then(setAll, () => undefined);
  useEffect(() => void load(), []);
  const assetTerms = new Set(Object.keys(FACETS).flatMap((key) => (asset.manifest[key] as string[] | undefined) ?? []));
  const automatic = all.filter(({ match }) => match.some((term) => assetTerms.has(term)));
  const save = (collections: string[]) => send("PUT", `assets/${id}/collections`, { collections });
  return (
    <Section title="Collections">
      <div className="flex flex-wrap gap-x-5 text-sm">
        {all.filter(({ match }) => match.length === 0).map((collection) => (
          <label key={collection.id} className="flex h-10 items-center gap-2">
            <input
              type="checkbox"
              disabled={busy}
              checked={current.includes(collection.id)}
              onChange={(event) =>
                void run(() => save(event.target.checked ? [...current, collection.id] : current.filter((entry) => entry !== collection.id)))
              }
            />
            {collection.name}
          </label>
        ))}
      </div>
      {automatic.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Added by tags once published: {automatic.map(({ name, match }) => `${name} (${match.filter((term) => assetTerms.has(term)).join(", ")})`).join(", ")}
        </p>
      )}
      <form
        className="mt-2 flex max-w-2xl flex-wrap gap-2 sm:flex-nowrap"
        onSubmit={(event) => {
          event.preventDefault();
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          void run(async () => {
            const match = terms.toLowerCase().split(",").map((term) => term.trim().replace(/\s+/g, "-")).filter(Boolean);
            await send("POST", "collections", { id: slug, name, match });
            setName("");
            setTerms("");
            await load();
            return match.length > 0 ? undefined : save([...new Set([...current, slug])]);
          });
        }}
      >
        <Input required value={name} onChange={(event) => setName(event.target.value)} placeholder="New collection" aria-label="New collection" />
        <Input value={terms} onChange={(event) => setTerms(event.target.value)} placeholder="Tags to gather (optional)" aria-label="Tags to gather" />
        <Button type="submit" variant="outline" disabled={busy}>
          Add
        </Button>
      </form>
    </Section>
  );
}

const REVIEWS = {
  visual: "I inspected the preview and the asset looks right.",
  technical: "I tested the downloadable files.",
  rights: "FrilLab may publish every public file under this license.",
};

/** Remounted for each revision, so an approval never outlives the content it was given for. */
function Publish({ asset, isDirty, busy, run }: { asset: AdminAsset; isDirty: boolean; busy: boolean; run: Run }) {
  const { id, version } = asset.manifest;
  if (isDirty) return <p>Save the details first.</p>;
  if (asset.blockers.length > 0) {
    return (
      <ul className="list-disc space-y-1 pl-5">
        {asset.blockers.map((blocker) => (
          <li key={blocker}>{blocker}</li>
        ))}
      </ul>
    );
  }
  return (
    <form
      className="grid max-w-2xl gap-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const note = new FormData(event.currentTarget).get("note");
        void run(
          () => send("POST", `assets/${id}/publish`, { revision: asset.revision, visual: true, technical: true, rights: true, note }),
          `Version ${version} is public`
        );
      }}
    >
      {Object.entries(REVIEWS).map(([key, text]) => (
        <label key={key} className="flex min-h-10 items-center gap-3">
          <input type="checkbox" required /> {text}
        </label>
      ))}
      <Field label="Evidence for the rights review (private)">
        <Textarea name="note" required maxLength={2000} />
      </Field>
      <p className="text-muted-foreground">Published versions cannot be edited.</p>
      <div>
        <Button type="submit" disabled={busy}>
          Publish {version}
        </Button>
      </div>
    </form>
  );
}

function VersionRow({ id, entry, busy, run }: { id: string; entry: AdminVersion; busy: boolean; run: Run }) {
  const change = (status: AdminVersion["status"], reason: string) =>
    run(() => send("POST", `assets/${id}/status`, { version: entry.version, status, reason }));
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap gap-x-4">
        <span className="font-medium">{entry.version}</span>
        <Badge>{label(entry.status)}</Badge>
        <span className="text-muted-foreground">
          {formatDate(entry.publishedAt)}, approved by {entry.reviewer}
        </span>
      </div>
      <p className="mt-1 text-muted-foreground">{entry.note}</p>
      {entry.reason && <p className="mt-1">Reason: {entry.reason}</p>}
      {entry.status !== "revoked" && (
        <details className="mt-1">
          <summary className="py-2 underline">{entry.status === "released" ? "Take offline" : "Change availability"}</summary>
          <form
            className="flex flex-wrap items-center gap-2 pt-1"
            onSubmit={(event) => {
              event.preventDefault();
              const { submitter } = event.nativeEvent as SubmitEvent;
              const reason = String(new FormData(event.currentTarget).get("reason"));
              void change((submitter as HTMLButtonElement).value as AdminVersion["status"], reason);
            }}
          >
            <Input name="reason" required maxLength={500} placeholder="Reason" aria-label="Reason" className="max-w-sm" />
            {entry.status === "released" ? (
              <Button type="submit" value="retired" variant="outline" disabled={busy}>
                Retire
              </Button>
            ) : (
              <Button type="submit" value="released" variant="outline" disabled={busy}>
                List again
              </Button>
            )}
            <Button type="submit" value="revoked" variant="destructive" disabled={busy}>
              Revoke permanently
            </Button>
            <p className="w-full text-muted-foreground">Retire hides the version and keeps existing installs working. Revoke also stops its downloads.</p>
          </form>
        </details>
      )}
    </li>
  );
}

export function AssetEditor({ asset, origin, onChange, onReload }: { asset: AdminAsset; origin: string; onChange: (asset: AdminAsset) => void; onReload: () => void }) {
  const { t, locale } = useMessages();
  const router = useRouter();
  const { manifest, preview } = asset;
  const { id } = manifest;
  const isDraft = preview.status === "draft";
  const [form, setForm] = useState(() => readForm(manifest));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean }>();
  const isRunning = useRef(false);
  const isDirty = isDraft && Object.keys(changes(manifest, form)).length > 0;

  const run: Run = async (action, done) => {
    if (isRunning.current) return false;
    isRunning.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await action();
      if (result) onChange(result);
      if (done) setMessage({ text: done, isError: false });
      return true;
    } catch (error) {
      setMessage({ text: (error as Error).message, isError: true });
      onReload();
      return false;
    } finally {
      isRunning.current = false;
      setBusy(false);
    }
  };

  return (
    <div>
      <Link prefetch={false} href="/admin" className="inline-flex h-10 items-center gap-2 text-sm hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All assets
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-6">
        <div>
          <h1 className="text-2xl font-semibold">{manifest.name}</h1>
          <p className="text-sm text-muted-foreground">
            {id} · {manifest.version} <Badge className="ml-1 align-middle">{label(preview.status)}</Badge>
          </p>
        </div>
        {asset.versions.some((entry) => entry.status === "released") && (
          <Link prefetch={false} href={`/assets/${id}`} className="underline">
            Public page
          </Link>
        )}
      </div>
      {message && (
        <p role={message.isError ? "alert" : "status"} className={`sticky top-0 z-10 mb-4 rounded-lg border bg-background px-4 py-3 ${message.isError ? "border-destructive text-destructive" : ""}`}>
          {message.text}
        </p>
      )}
      <Files asset={asset} isDraft={isDraft} busy={busy} run={run} />
      {isDraft && <Details asset={asset} form={form} setForm={setForm} isDirty={isDirty} busy={busy} run={run} />}
      <Collections asset={asset} busy={busy} run={run} />
      <Section title={isDraft ? "Private preview" : "Page"}>
        <div className="rounded-lg border p-4 sm:p-6">
          <AssetView asset={preview} origin={origin} t={t} locale={locale} isPreview />
        </div>
      </Section>
      {isDraft ? (
        <Section title="Publish">
          <Publish key={asset.revision} asset={asset} isDirty={isDirty} busy={busy} run={run} />
        </Section>
      ) : (
        <Section title="New version">
          <form
            className="flex max-w-sm gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const version = new FormData(event.currentTarget).get("version");
              void run(() => send("POST", `assets/${id}/versions`, { version }), "Draft started. The public version stays online.");
            }}
          >
            <Input name="version" required placeholder={`After ${manifest.version}`} aria-label="New version number" />
            <Button type="submit" variant="outline" disabled={busy}>
              Start draft
            </Button>
          </form>
        </Section>
      )}
      {asset.versions.length > 0 && (
        <Section title="Releases">
          <ul className="divide-y rounded-lg border text-sm">
            {asset.versions.map((entry) => (
              <VersionRow key={`${entry.version} ${entry.status}`} id={id} entry={entry} busy={busy} run={run} />
            ))}
          </ul>
        </Section>
      )}
      <details className="border-t py-6">
        <summary className="font-semibold">Activity</summary>
        <ul className="mt-3 space-y-1 text-sm">
          {asset.events.map((event) => (
            <li key={`${event.at} ${event.action}`}>
              {new Date(event.at).toLocaleString("en")}: {event.action} {typeof event.details.path === "string" ? event.details.path : ""}{" "}
              <span className="text-muted-foreground">{event.actor}</span>
            </li>
          ))}
        </ul>
      </details>
      {isDraft && asset.versions.length === 0 && (
        <details className="border-t py-6 text-sm">
          <summary className="font-semibold">Delete draft</summary>
          <Button
            variant="destructive"
            className="mt-3"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await send<unknown>("DELETE", `assets/${id}`);
                router.push("/admin");
              })
            }
          >
            Delete this draft and its files
          </Button>
        </details>
      )}
    </div>
  );
}
