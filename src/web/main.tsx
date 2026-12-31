import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  Route,
  Bookmark,
  ExternalLink,
  CheckCheck,
  CloudUpload,
  CircleDot,
  BookOpen,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUserRound,
  Copy,
  Menu,
  MessageCircle,
  MessagesSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Meh,
  Frown,
  Trash2,
  X,
  Zap,
  PanelLeft,
  Globe,
  RefreshCw,
  Check,
  CircleHelp,
} from "lucide-react";
import {
  kbUrl,
  type Candidate,
  type Thread,
  type Turn,
  type Rating,
  type Meter,
  type Result,
  type JobView,
  type DailyUsage,
} from "../shared.mts";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import { ProfileForm, type ProfilePreview } from "./ProfileForm";
import Welcome from "./Welcome";
const Planner = React.lazy(() => import("./Planner"));
import type { Report } from "../domain/report.mts";
import { totals, ratings } from "./usage";
const Analytics = React.lazy(() => import("./Analytics"));
import { JobCards, type Shortlist } from "./Jobs";
import { listingIntent } from "../domain/listing.mts";
const SavedJobs = React.lazy(async () => ({
  default: (await import("./SavedJobs")).SavedJobs,
}));
import "./style.css";
import "./panels.css";
import "./comparison.css";
import "./analytics.css";
import { summarize } from "../domain/report.mts";

type Data = {
  threads: Thread[];
  gemini: boolean;
  gateway?: boolean;
  model?: string;
  jobs: boolean;
  staff: boolean;
  saved: string[];
};

type TurnRequest = {
  id: string;
  threadId: string;
  question: string;
  allowModel: boolean;
  candidate?: Candidate;
  jobView?: JobView;
};
class RejectedInput extends Error {}

async function api<T>(
  url: string,
  method = "GET",
  body?: unknown,
  token?: string,
): Promise<T> {
  const file = body instanceof FormData;
  const r = await fetch("/api/" + url, {
    method,
    signal: AbortSignal.timeout(90000),
    headers: {
      ...(file || !body ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: file ? body : JSON.stringify(body),
  });
  const result = await r.json().catch(() => undefined);
  if (!r.ok) {
    const message =
      result?.error || "Could not reach Compass. Please try again.";
    if (
      r.status >= 400 &&
      r.status < 500 &&
      ![408, 409, 429].includes(r.status)
    )
      throw new RejectedInput(message);
    throw Error(message);
  }
  if (result == null) throw Error("Incomplete reply. Please try again.");
  return result;
}
const time = (date: string) =>
  new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const followUps = (turn: Turn) => {
  if (turn.jobRef)
    return [
      "Which skills am I missing?",
      "Where can I learn those skills?",
      "Is it remote?",
    ];
  if (turn.awaitingMode) return ["Remote only", "Hybrid only", "Onsite only"];
  if (turn.topic === "Jobs")
    return turn.jobs?.length
      ? [
          turn.workModes?.length || turn.workMode || turn.cities?.length
            ? "Show all jobs"
            : "Remote only",
          "Why this job?",
        ]
      : turn.retry
        ? []
        : turn.awaitingKeyword
          ? ["Python", "React", "Data analyst"]
          : turn.workModes?.length || turn.workMode || turn.cities?.length
            ? ["Show all jobs"]
            : ["Find Python jobs", "Find React jobs"];
  if (turn.week)
    return [
      ...(turn.week < 6 ? ["What about the next week?"] : []),
      "What is the capstone project?",
      "Compare Accelerator plans",
    ];
  if (turn.topic === "Pricing")
    return ["Is placement guaranteed?", "When is the next cohort?"];
  if (turn.topic === "Careers")
    return ["What will I build?", "Find AI engineer jobs"];
  if (turn.sources?.some((s) => s.id === "curriculum"))
    return ["Compare Accelerator plans", "What does an FDE do?"];
  if (turn.topic === "Programs")
    return [
      "Compare the two plans",
      "Who teaches the courses?",
      "What will I learn?",
    ];
  return ["Explore programs", "Find Python jobs"];
};
function App() {
  const [allowModel, setAllowModel] = useState(
    () => localStorage.getItem("compass.model") !== "off",
  );
  const [data, setData] = useState<Data>({
    threads: [],
    gemini: false,
    jobs: false,
    staff: false,
    saved: [],
  });
  const [active, setActive] = useState<string>(""),
    [draft, setDraft] = useState(""),
    [filter, setFilter] = useState("");
  const [drawer, setDrawer] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  const [loading, setLoading] = useState(true),
    [pending, setPending] = useState(""),
    [error, setError] = useState("");
  const [modal, setModal] = useState(""),
    [preview, setPreview] = useState<ProfilePreview>(),
    [upload, setUpload] = useState(false);
  const [staff, setStaff] = useState<{
      reports: Report[];
      daily: DailyUsage;
    }>(),
    [meter, setMeter] = useState<Meter[]>([]);
  const file = useRef<HTMLInputElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    bottom = useRef<HTMLDivElement>(null);
  const current = data.threads.find((t) => t.id === active);
  const turns = current?.turns || [];
  const shortlist = useRef<Shortlist>(null);
  const latestJobs = turns.findLast(
    (t) =>
      t.jobs != null ||
      t.awaitingKeyword ||
      t.awaitingMode ||
      t.retry ||
      t.topic !== "Jobs",
  );
  const busy = !!pending || loading || upload;
  const meters = turns.flatMap((t) => t.meter || []);
  const visible =
    modal !== "search"
      ? []
      : data.threads.flatMap((t) => {
          const query = filter.trim().toLowerCase();
          if (!query || t.title.toLowerCase().includes(query))
            return [{ thread: t, match: undefined as Turn | undefined }];
          const match = t.turns.find(
            (m) =>
              m.question.toLowerCase().includes(query) ||
              m.answer.toLowerCase().includes(query),
          );
          return match ? [{ thread: t, match }] : [];
        });
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const drafts = useRef(new Map<string, string>());
  // Keep the original IDs only in memory. No drafts or profiles in local storage.
  const [unconfirmed, setUnconfirmed] = useState<TurnRequest>();
  const [marking, setMarking] = useState(false);
  const [jobQuery, setJobQuery] = useState("");
  const [drag, setDrag] = useState(false);
  const saved = new Set(data.saved);
  const library = new Map<string, Result>();
  if (modal === "saved" || modal === "planner" || modal === "plans")
    for (const t of data.threads)
      for (const m of [...t.turns].reverse())
        for (const item of m.jobs ?? [])
          if (saved.has(item.job.url) && !library.has(item.job.url))
            library.set(item.job.url, item);
  async function bookmark(url: string) {
    if (marking) return;
    setMarking(true);
    try {
      const urls = await api<string[]>("bookmarks", "PUT", {
        url,
        saved: !saved.has(url),
      });
      setData((d) => ({ ...d, saved: urls }));
    } catch (e) {
      setError((e as Error).message);
      setModal("");
    } finally {
      setMarking(false);
    }
  }
  useEffect(() => {
    const target = dialog.current;
    if (modal && target && !target.open) {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      target.showModal();
    }
    if (!modal && opener.current) {
      const previous = opener.current;
      opener.current = null;
      if (document.activeElement === document.body && !pending) {
        previous.focus({ preventScroll: true });
        if (document.activeElement === document.body)
          input.current?.focus({ preventScroll: true });
      }
    }
    if (modal) {
      setDrawer(false);
      setDrag(false);
    }
    if (modal === "jobs") setJobQuery("");
    if (modal === "search") setFilter("");
    if (modal !== "analytics") setStaff(undefined);
  }, [modal]);
  function choose(id: string, discard = false) {
    if (!discard && draft) drafts.current.set(active, draft);
    else drafts.current.delete(active);
    setUnconfirmed(undefined);
    setActive(id);
    localStorage.setItem("thread", id);
    setDraft(drafts.current.get(id) ?? "");
    drafts.current.delete(id);
    setError("");
    setDrawer(false);
    setModal("");
    setFilter("");
    if (!id) input.current?.focus();
  }
  useEffect(() => {
    api<Data>("threads")
      .then((d) => {
        setData(d);
        setActive(localStorage.getItem("thread") || "");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    const last = bottom.current?.parentElement?.querySelectorAll(".reply");
    const newest = last?.[last.length - 1];
    if (
      !pending &&
      newest &&
      newest.clientHeight >
        (newest.parentElement?.parentElement?.clientHeight || 0) * 0.7
    ) {
      newest.scrollIntoView({ block: "start" });
    } else bottom.current?.scrollIntoView({ block: "end" });
  }, [active, turns.length, pending]);
  const [destination, setDestination] = useState("");
  useEffect(() => {
    if (!destination || modal) return;
    const reply = document.getElementById("reply-" + destination);
    reply?.focus({ preventScroll: true });
    reply?.scrollIntoView({ block: "center" });
    setDestination("");
  }, [destination, modal]);
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = input.current.scrollHeight + "px";
    }
  }, [draft]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal("search");
      }
      if (e.key === "Escape") {
        setModal("");
        setDrawer(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  function save(t: Thread) {
    setData((d) => ({
      ...d,
      threads: [t, ...d.threads.filter((row) => row.id !== t.id)],
    }));
  }
  function acceptReply(row: Thread) {
    save(row);
    setActive(row.id);
    localStorage.setItem("thread", row.id);
  }
  async function send(text: string, candidate?: Candidate) {
    const q = text.trim();
    if (!q || busy) return;
    const list = shortlist.current;
    if (
      !candidate &&
      list &&
      turns.at(-1)?.topic === "Jobs" &&
      /^(?:show |see )?more(?: jobs| results| roles)?[.!?]*$/i.test(q)
    ) {
      list.more();
      setDraft("");
      return;
    }
    const jobView =
      !candidate && list && turns.at(-1)?.topic === "Jobs" && listingIntent(q)
        ? list.view
        : undefined;
    const same =
      unconfirmed?.question === q &&
      unconfirmed.candidate === candidate &&
      (!current || unconfirmed.threadId === current.id);
    const request: TurnRequest = same
      ? {
          ...unconfirmed,
          allowModel: unconfirmed.allowModel && allowModel,
        }
      : {
          id: crypto.randomUUID(),
          threadId: current?.id || crypto.randomUUID(),
          question: q,
          candidate,
          jobView,
          allowModel: !jobView && data.gemini && allowModel,
        };
    setUnconfirmed(undefined);
    setDraft("");
    setError("");
    setModal("");
    setPreview(undefined);
    setPending(q);
    try {
      const row = await api<Thread>("turns", "POST", request);
      acceptReply(row);
    } catch (e) {
      if (e instanceof RejectedInput) {
        setError(e.message);
        if (candidate) {
          setPreview(candidate);
          setModal("profile");
        } else setDraft(q);
        return;
      }
      // A lost response may hide a committed turn. Reconcile first, never
      // automatically repeat a chargeable request.
      const latest = await api<Data>("threads").catch(() => undefined);
      const saved = latest?.threads.find(
        (t) =>
          t.id === request.threadId && t.turns.some((m) => m.id === request.id),
      );
      if (saved) {
        acceptReply(saved);
        return;
      }
      setUnconfirmed(request);
      setError(
        e instanceof TypeError ||
          (e instanceof Error && e.name === "TimeoutError")
          ? "Couldn’t confirm delivery. Retry this message when connected."
          : (e as Error).message,
      );
      if (!candidate) setDraft(q);
    } finally {
      setPending("");
      input.current?.focus();
    }
  }
  async function rate(
    id: string,
    feedback: { rating: Rating } | { index: number; helpful: boolean | null },
  ) {
    try {
      save(
        await api<Thread>("feedback", "PUT", {
          threadId: active,
          id,
          ...feedback,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function remove(all = false) {
    try {
      const { saved } = await api<{ saved: string[] }>(
        all ? "threads" : "threads/" + active,
        "DELETE",
      );
      setData((d) => ({
        ...d,
        saved,
        threads: all ? [] : d.threads.filter((t) => t.id !== active),
      }));
      if (all) drafts.current.clear();
      choose("", true);
    } catch (e) {
      setModal("");
      setError((e as Error).message);
    }
  }
  async function attach(f?: File) {
    if (!f || busy) return;
    setError("");
    setUpload(true);
    const form = new FormData();
    form.append("resume", f);
    try {
      setPreview(await api<ProfilePreview>("preview", "POST", form));
      setModal("profile");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUpload(false);
    }
  }
  function usage(items: Meter[]) {
    setMeter(items);
    setModal("usage");
  }
  function report() {
    setStaff(undefined);
    setModal("analytics");
    setDrawer(false);
  }
  const dialogs: Record<string, string> = {
    analytics: "Analytics",
    profile: "Review your profile",
    usage: "Token usage",
    delete: "Delete this chat?",
    clear: "Delete all chats?",
    about: "About Compass",
    search: "Search chats",
    saved: "Saved jobs",
    planner: "Career planner",
    plans: "Career planner",
    jobs: "Find jobs",
    upload: "Review my resume",
  };
  return (
    <div
      className={
        "app " + (drawer ? "drawer " : "") + (collapsed ? "collapsed" : "")
      }
    >
      {drawer && (
        <button
          aria-label="Close sidebar"
          className="cover"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside>
        <div className="brand">
          <img src="/compass.svg" alt="" />
          Alumnx <span>Compass</span>
          <button
            className="mobile"
            aria-label="Close"
            onClick={() => setDrawer(false)}
          >
            <X />
          </button>
        </div>
        <button
          className="primary new"
          disabled={busy}
          onClick={() => choose("")}
        >
          <Plus />
          New chat
        </button>
        <button className="nav" onClick={() => setModal("search")}>
          <Search />
          Search chats <kbd>Ctrl K</kbd>
        </button>
        <button className="nav" onClick={() => setModal("saved")}>
          <Bookmark />
          Saved jobs {!!saved.size && <b className="count">{saved.size}</b>}
        </button>
        <button
          className="nav"
          disabled={busy}
          onClick={() => setModal("planner")}
        >
          <Route />
          Career planner
        </button>
        <button className="nav" onClick={report}>
          <ChartNoAxesCombined />
          Analytics
        </button>
        <div className="separator" />
        <span className="label">Recent chats</span>
        <div className="history">
          {data.threads.map((t) => (
            <button
              disabled={busy}
              key={t.id}
              className={"nav " + (active === t.id ? "selected" : "")}
              onClick={() => choose(t.id)}
            >
              <MessageCircle />
              <span>{t.title}</span>
            </button>
          ))}
          {!data.threads.length && !loading && (
            <div className="blank">
              <MessagesSquare size={26} />
              <b>No chats yet</b>
              <p>Your conversations will appear here.</p>
            </div>
          )}
        </div>
        <span className="label">Resources</span>
        <a className="nav" href={kbUrl} target="_blank" rel="noreferrer">
          <BookOpen />
          Knowledge base
          <ArrowUpRight />
        </a>
        <a
          className="nav"
          href="https://alumnx.com/jobs"
          target="_blank"
          rel="noreferrer"
        >
          <BriefcaseBusiness />
          Alumnx Jobs
          <ArrowUpRight />
        </a>
        <div className="account">
          <div className="avatar">
            <CircleUserRound />
          </div>
          <div>
            <b>Guest user</b>
            <small>Private workspace</small>
          </div>
          <button aria-label="About Compass" onClick={() => setModal("about")}>
            <CircleHelp />
          </button>
        </div>
      </aside>
      <main className={!turns.length && !pending ? "start" : ""}>
        <header>
          <button
            className="toggle"
            aria-label="Toggle sidebar"
            onClick={() =>
              window.innerWidth <= 800
                ? setDrawer(!drawer)
                : setCollapsed(!collapsed)
            }
          >
            <PanelLeft className="desktop" />
            <Menu className="mobile" />
          </button>
          <div className="identity">
            <img src="/compass.svg" alt="" />
            <div>
              <b>Compass AI</b>
              <small>
                <i />
                {loading
                  ? "Connecting"
                  : data.gemini && allowModel
                    ? "Gemini enabled"
                    : "Knowledge base ready"}
              </small>
            </div>
          </div>
          <div className="actions">
            <button className="pill" onClick={() => usage(meters)}>
              <Zap /> {totals(meters).tokens.toLocaleString()} tokens{" "}
              <ChevronDown />
            </button>
            <button aria-label="Chat options" onClick={() => setModal("about")}>
              <MoreHorizontal />
            </button>
          </div>
        </header>
        <section className="feed" aria-label="Conversation" aria-live="polite">
          {!turns.length && !pending ? (
            <Welcome
              gemini={data.gemini && allowModel}
              busy={busy}
              send={send}
              open={setModal}
            />
          ) : (
            <div className="timeline">
              {turns.map((t, i) => (
                <React.Fragment key={t.id}>
                  <div className="bubble mine">
                    {t.question}
                    <time>
                      {time(t.created)} <CheckCheck />
                    </time>
                  </div>
                  <div className="reply" id={"reply-" + t.id} tabIndex={-1}>
                    <img src="/compass.svg" alt="Compass" />
                    <div className="bubble">
                      <div className="answer">{t.answer}</div>
                      {t.jobRef && (
                        <OriginalListing turns={turns} reference={t.jobRef} />
                      )}
                      {!!t.sources?.length && (
                        <details
                          className="sources"
                          onToggle={(e) => {
                            if (e.currentTarget.open && i === turns.length - 1)
                              e.currentTarget
                                .closest(".reply")
                                ?.nextElementSibling?.scrollIntoView({
                                  block: "nearest",
                                });
                          }}
                        >
                          <summary>
                            <BookOpen /> {t.sources.length}{" "}
                            {t.sources.length === 1 ? "source" : "sources"}{" "}
                            <ChevronDown />
                          </summary>
                          {t.sources.map((s) => (
                            <div key={s.id}>
                              <b>
                                {s.heading} · p. {s.page}
                              </b>
                              {s.excerpt && <p>{s.excerpt}</p>}
                            </div>
                          ))}
                          <a href={kbUrl} target="_blank" rel="noreferrer">
                            Open Alumnx knowledge base <ExternalLink />
                          </a>
                        </details>
                      )}
                      {!!t.jobs?.length && (
                        <JobCards
                          vote={(index, helpful) =>
                            rate(t.id, { index, helpful })
                          }
                          ref={t === latestJobs ? shortlist : undefined}
                          ask={
                            t === latestJobs && turns.at(-1)?.topic === "Jobs"
                              ? (position) =>
                                  send("Tell me about job " + position)
                              : undefined
                          }
                          turn={t}
                          saved={saved}
                          toggle={bookmark}
                          edit={(c) => {
                            setPreview(c);
                            setModal("profile");
                          }}
                          learn={(skill) =>
                            send(
                              "Where can I learn " +
                                skill +
                                " in the Accelerator curriculum?",
                            )
                          }
                        />
                      )}
                      {t.retry && (
                        <button
                          className="retry"
                          disabled={busy}
                          onClick={() => send(t.question, t.profile)}
                        >
                          <RefreshCw />
                          Retry search
                        </button>
                      )}
                      <div className="meta">
                        <button onClick={() => usage(t.meter || [])}>
                          <Zap />
                          {t.meter?.some(
                            (m) => m.stage === "Knowledge" && !m.failure,
                          )
                            ? "Gemini · "
                            : ""}
                          {totals(t.meter || []).tokens} tokens
                        </button>
                        <time>{time(t.created)}</time>
                      </div>
                    </div>
                  </div>
                  <div className="feedback">
                    {[Smile, Meh, Frown].map((Icon, i) => (
                      <button
                        key={i}
                        disabled={busy}
                        title={ratings[i]}
                        aria-label={ratings[i]}
                        aria-pressed={t.rating === ratings[i]}
                        onClick={() => rate(t.id, { rating: ratings[i] })}
                      >
                        <Icon />
                      </button>
                    ))}
                    <CopyButton text={t.answer} />
                    {t.rating && <small>{t.rating}</small>}
                  </div>
                  {i === turns.length - 1 && !pending && (
                    <div className="follow">
                      {t.sources?.some(
                        (s) =>
                          s.id === "plans" ||
                          (s.id === "fees" && t.plan !== "mentoring"),
                      ) && (
                        <button
                          disabled={busy}
                          onClick={() => setModal("plans")}
                        >
                          Compare side by side
                        </button>
                      )}
                      {(t.topic === "Careers" ||
                        !!t.week ||
                        !!t.jobs?.length) && (
                        <button
                          disabled={busy}
                          onClick={() => setModal("planner")}
                        >
                          Build my learning path
                        </button>
                      )}
                      {followUps(t).map((q) => (
                        <button key={q} disabled={busy} onClick={() => send(q)}>
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </React.Fragment>
              ))}
              {pending && (
                <>
                  <div className="bubble mine">{pending}</div>
                  <div className="reply">
                    <img src="/compass.svg" alt="" />
                    <div className="bubble thinking">
                      Checking{" "}
                      {/\b(job|jobs|resume|roles)\b/i.test(pending)
                        ? "Alumnx Jobs"
                        : "your question"}
                      …
                    </div>
                  </div>
                </>
              )}
              <div ref={bottom} />
            </div>
          )}
        </section>
        <footer>
          {error && (
            <div role="alert">
              <span>{error}</span>
              {unconfirmed && (
                <button
                  type="button"
                  className="retryTurn"
                  disabled={busy}
                  onClick={() =>
                    send(unconfirmed.question, unconfirmed.candidate)
                  }
                >
                  {unconfirmed.candidate
                    ? "Retry profile search"
                    : "Retry message"}
                </button>
              )}
              <button aria-label="Dismiss" onClick={() => setError("")}>
                <X />
              </button>
            </div>
          )}
          <input
            hidden
            type="file"
            ref={file}
            accept=".pdf,.docx,.doc"
            onChange={(e) => {
              attach(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <button
              type="button"
              aria-label="Attach resume"
              title="Attach resume"
              disabled={busy}
              onClick={() => setModal("upload")}
            >
              <Paperclip />
            </button>
            <textarea
              rows={1}
              aria-label="Message Compass"
              ref={input}
              placeholder={upload ? "Reading your resume…" : "Message Compass…"}
              value={draft}
              maxLength={1500}
              readOnly={!!pending}
              onChange={(e) => {
                if (unconfirmed) {
                  setUnconfirmed(undefined);
                  setError("");
                }
                setDraft(e.target.value);
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(draft);
                }
              }}
            />
            <button
              className="send"
              aria-label="Send message"
              disabled={busy || !draft.trim()}
            >
              <Send />
            </button>
          </form>
          <div className="footnote">
            <ShieldCheck />
            {data.gateway && allowModel ? (
              <button type="button" onClick={() => setModal("about")}>
                AI requests are logged. Avoid private details. Settings
              </button>
            ) : data.gemini && !allowModel ? (
              <button type="button" onClick={() => setModal("about")}>
                Gemini is off. Manage AI settings
              </button>
            ) : (
              "History is linked to this browser. Verify important details."
            )}
          </div>
        </footer>
      </main>
      {modal && (
        <dialog
          ref={dialog}
          aria-label={dialogs[modal]}
          onCancel={() => setModal("")}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              const b = e.currentTarget.getBoundingClientRect();
              if (
                e.clientX < b.left ||
                e.clientX > b.right ||
                e.clientY < b.top ||
                e.clientY > b.bottom
              )
                setModal("");
            }
          }}
          className={"modal " + modal}
        >
          <div className="heading">
            <h2>
              {staff && modal === "analytics"
                ? "Staff analytics"
                : dialogs[modal]}
            </h2>
            <button aria-label="Close dialog" onClick={() => setModal("")}>
              <X />
            </button>
          </div>
          {(modal === "planner" || modal === "plans") && (
            <React.Suspense fallback={<p>Loading…</p>}>
              <Planner
                plans={modal === "plans"}
                threads={data.threads}
                jobs={[...library.values()].map((item) => item.job)}
                ask={send}
              />
            </React.Suspense>
          )}
          {modal === "profile" && preview && (
            <ProfileForm
              candidate={preview}
              submit={(c) =>
                send(
                  "Match my resume to " + (c.targetRole || "open") + " jobs",
                  c,
                )
              }
            />
          )}
          {modal === "analytics" && (
            <React.Suspense fallback={<p role="status">Loading…</p>}>
              <Analytics
                revisit={
                  busy || staff
                    ? undefined
                    : (threadId, turnId) => {
                        if (threadId !== active) choose(threadId);
                        else setModal("");
                        setDestination(turnId);
                      }
                }
                rows={
                  staff?.reports ||
                  data.threads.map(({ id, title, turns }) => ({
                    id,
                    title,
                    turns: turns.map(summarize),
                  }))
                }
                staff={!!staff}
                daily={staff?.daily}
                showStaff={data.staff}
                login={async (token) =>
                  setStaff(
                    await api<{ reports: Report[]; daily: DailyUsage }>(
                      "staff?daily=1",
                      "GET",
                      undefined,
                      token,
                    ),
                  )
                }
              />
            </React.Suspense>
          )}
          {modal === "saved" && (
            <React.Suspense fallback={<p role="status">Loading…</p>}>
              <SavedJobs
                items={data.saved.flatMap((url) =>
                  library.has(url) ? [library.get(url)!] : [],
                )}
                threads={data.threads}
                saved={saved}
                toggle={bookmark}
                find={() => setModal("jobs")}
              />
            </React.Suspense>
          )}
          {modal === "usage" && <Usage items={meter} />}
          {modal === "search" && (
            <>
              <input
                autoFocus
                value={filter}
                placeholder="Search your conversations"
                onChange={(e) => setFilter(e.target.value)}
              />
              {visible.map(({ thread: t, match }) => (
                <button
                  disabled={busy}
                  className="nav"
                  key={t.id}
                  onClick={() => {
                    choose(t.id);
                    if (match) setDestination(match.id);
                  }}
                >
                  <MessageCircle />
                  <span>
                    {t.title}
                    {match && (
                      <small className="searchPreview">
                        {searchExcerpt(match, filter)}
                      </small>
                    )}
                  </span>
                </button>
              ))}
              {!visible.length && <p>No conversations found.</p>}
            </>
          )}
          {modal === "jobs" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(
                  "Find jobs for " +
                    new FormData(e.currentTarget).get("keyword"),
                );
              }}
            >
              <p>
                {data.jobs
                  ? "Search Alumnx Jobs by title or skill."
                  : "Job search is unavailable until the server has an Alumnx MCP URL."}
              </p>
              <input
                autoFocus
                required
                pattern=".*\S.*"
                maxLength={60}
                value={jobQuery}
                onChange={(e) => setJobQuery(e.target.value)}
                name="keyword"
                aria-label="Role or skill"
                placeholder="e.g. Python developer"
              />
              <div className="suggestions">
                {["Python", "AI engineer", "React", "Data analyst"].map((s) => (
                  <button type="button" key={s} onClick={() => setJobQuery(s)}>
                    {s}
                  </button>
                ))}
              </div>
              <button
                className="primary"
                disabled={busy || !jobQuery.trim() || !data.jobs}
              >
                <Search />
                Search jobs
              </button>
            </form>
          )}
          {modal === "upload" && (
            <>
              <button
                className={"dropzone " + (drag ? "hover" : "")}
                disabled={busy}
                onClick={() => {
                  setModal("");
                  file.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setModal("");
                  attach(e.dataTransfer.files[0]);
                }}
              >
                <CloudUpload />
                <b>Choose resume</b>
                <span>or drop a file here</span>
                <small>PDF, DOCX or DOC · Up to 5 MB</small>
              </button>
              <p>
                Use your own or a fictional resume. We discard the file after
                reading it. You can edit the extracted details before sending
                them to Alumnx Jobs.
              </p>
              <button
                className="manual"
                onClick={() => {
                  setPreview({ skills: [] });
                  setModal("profile");
                }}
              >
                <CircleDot />
                Enter skills manually
              </button>
            </>
          )}
          {modal === "about" && (
            <>
              <p>
                Compass uses the Alumnx overview for course information and
                Alumnx Jobs for listings. Your chat history is linked to this
                browser. Delete your chats before clearing cookies. Losing
                browser access leaves saved records on the server.
              </p>
              <div className="record">
                <BookOpen />
                Knowledge search <b>Local</b>
              </div>
              <div className="record">
                <Globe />
                Alumnx Jobs <b>{data.jobs ? "Configured" : "Not configured"}</b>
              </div>
              <div className="record">
                <Zap />
                Gemini{" "}
                <b>
                  {data.gemini
                    ? allowModel
                      ? data.model
                      : "Off"
                    : "Not configured"}
                </b>
              </div>
              {data.gemini && (
                <section className="aiSettings">
                  <label>
                    <input
                      type="checkbox"
                      checked={allowModel}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        setAllowModel(enabled);
                        localStorage.setItem(
                          "compass.model",
                          enabled ? "on" : "off",
                        );
                      }}
                    />
                    Use Gemini for answers and sentiment
                  </label>
                  <p>
                    {data.gateway
                      ? "The gateway operator can read and log AI requests and replies. "
                      : ""}
                    Turn this off to keep new messages out of Gemini. Job
                    searches still send keywords or confirmed profile fields to
                    Alumnx Jobs.
                  </p>
                </section>
              )}
              {current && (
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => setModal("delete")}
                >
                  <Trash2 />
                  Delete this chat
                </button>
              )}
              {!!data.threads.length && (
                <button
                  className="danger"
                  disabled={busy || marking}
                  onClick={() => setModal("clear")}
                >
                  <Trash2 />
                  Delete all chats
                </button>
              )}
            </>
          )}
          {modal === "clear" && (
            <>
              <p>
                This permanently removes all {data.threads.length} chats linked
                to this browser, including profiles, ratings and saved jobs. You
                can’t undo this.
              </p>
              <button
                className="danger"
                disabled={busy || marking}
                onClick={() => remove(true)}
              >
                Permanently delete all
              </button>
              <button className="manual" onClick={() => setModal("about")}>
                Cancel
              </button>
            </>
          )}
          {modal === "delete" && (
            <>
              <p>
                This permanently removes this conversation, its saved profile
                and ratings.
              </p>
              <button className="danger" onClick={() => remove()}>
                Delete chat
              </button>
            </>
          )}
        </dialog>
      )}
    </div>
  );
}
function searchExcerpt(turn: Turn, filter: string) {
  const query = filter.trim().toLowerCase();
  const text = turn.question.toLowerCase().includes(query)
    ? turn.question
    : turn.answer;
  const index = text.toLowerCase().indexOf(query);
  const start = Math.max(0, index - 25);
  return (
    (start ? "…" : "") +
    text.slice(start, start + 90) +
    (text.length > start + 90 ? "…" : "")
  );
}
function CopyButton({ text }: { text: string }) {
  const [ok, set] = useState(false);
  return (
    <button
      title="Copy answer"
      aria-label="Copy answer"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        set(true);
        setTimeout(() => set(false), 1600);
      }}
    >
      {ok ? <Check /> : <Copy />}
    </button>
  );
}
function OriginalListing({
  turns,
  reference,
}: {
  turns: Turn[];
  reference: NonNullable<Turn["jobRef"]>;
}) {
  const item = turns.find((t) => t.id === reference.turnId)?.jobs?.[
    reference.index
  ];
  return item ? (
    <a
      className="originalJob"
      href={item.job.url}
      target="_blank"
      rel="noreferrer"
    >
      Open original listing <ExternalLink />
    </a>
  ) : null;
}
function Usage({ items }: { items: Meter[] }) {
  const { tokens, cost } = totals(items);
  return (
    <>
      <p>
        {tokens.toLocaleString()} tokens · {cost} estimated
      </p>
      {!items.length && (
        <p>
          Local retrieval and job searches use no Gemini tokens. Portal
          processing costs are unavailable.
        </p>
      )}
      {items.map((item, i) => (
        <div className="usageItem" key={i}>
          <b>{item.stage}</b>
          <small>{item.model}</small>
          {item.failure && (
            <small>
              {item.failure === "unsupported"
                ? "Insufficient evidence"
                : "AI check incomplete · " + item.failure}
            </small>
          )}
          <p>
            {item.input} input · {item.output} output · {item.thinking} thinking
            · {item.nano === null ? "Cost unknown" : totals([item]).cost}
          </p>
        </div>
      ))}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
