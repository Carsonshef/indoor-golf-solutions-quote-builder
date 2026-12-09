"use client";

import "./intake.css";
import "./navigation.css";
import "./projects.css";
import "./connections.css";
import "./polish.css";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Settings } from "./settings";
import { Connections } from "./connections";
import { Configuration, Product, Project } from "../lib/types";
import {
  cloudBootstrap,
  deleteCloudProject,
  getMyEmail,
  recommendations,
  retryRoomConcept,
  saveCloudProject,
  sendCloudProposal,
} from "../lib/cloud-projects";
import { supabase, supabaseConfigured } from "../lib/supabase";
import { installStaticApiShim } from "../lib/static-api-shim";
import { credentialsFromForm, isPasswordSetupLink, recoveryRedirectUrl } from "../lib/auth";

type Boot = { catalog: Product[]; catalogMode: string; projects: Project[] };
type AuthMode = "sign-in" | "sign-up" | "request-reset" | "choose-password";
const money = (c: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(c / 100);
const labels: Record<string, string> = {
  roomType: "Room type",
  clearHeightInches: "Clear ceiling height",
  heightReference: "Height measurement reference",
  widthInches: "Room width",
  depthInches: "Room depth",
  ceilingStyle: "Ceiling shape",
  obstructions: "Obstructions",
  accessNotes: "Access notes",
  handedness: "Players",
  playerCount: "Player count",
  handicap: "Handicap index",
  typicalScore: "Typical 18-hole score",
  experience: "Golf experience",
  beginners: "Beginners",
  purpose: "Primary use",
  yardageImportance: "Accurate yardage importance",
  ballAccuracy: "Ball data importance",
  clubAccuracy: "Club data importance",
  development: "Improvement focus",
  outcome: "Desired outcome",
  softwarePriority: "Software priority",
  courseLibrary: "Requested playable courses",
  multiplayer: "Multiplayer / league",
  multisportGames: "Multisport games",
  golfGames: "Golf games",
  resolution: "Image quality",
  displayPreference: "Main display",
  additionalDisplays: "Additional displays",
  additionalDisplayCount: "Additional display count",
  noiseReduction: "Noise reduction elsewhere in house",
  seating: "Seating",
  turf: "Turf / flooring material",
  turfWidthInches: "Desired turf width",
  turfDepthInches: "Desired turf depth",
  appearance: "Preferred look",
  sunlight: "Sunlight reaches room / screen",
  sunlightBlockable: "Sunlight can be blocked",
  indoorLight: "Indoor lights during play",
  budget: "Equipment budget",
  budgetIncludesInstall: "Budget includes installation",
  installation: "Installation preference",
  electrical: "Electrical status",
  diyExperience: "DIY comfort",
  floorBuildup: "Historical floor build-up",
  monitorPreference: "Historical monitor preference",
  coursePlay: "Historical course-play interest",
  gaming: "Historical generic games",
  secondaryDisplay: "Historical second display",
  sound: "Historical sound preference",
  putting: "Historical putting preference",
  ambientLight: "Historical natural light",
};
const groups: [string, string[]][] = [
  [
    "Room",
    [
      "roomType",
      "clearHeightInches",
      "heightReference",
      "widthInches",
      "depthInches",
      "ceilingStyle",
      "obstructions",
      "accessNotes",
    ],
  ],
  [
    "Players & goals",
    [
      "handedness",
      "playerCount",
      "handicap",
      "typicalScore",
      "experience",
      "beginners",
      "purpose",
    ],
  ],
  [
    "Performance",
    [
      "yardageImportance",
      "ballAccuracy",
      "clubAccuracy",
      "development",
      "outcome",
    ],
  ],
  [
    "Experience",
    [
      "softwarePriority",
      "courseLibrary",
      "multiplayer",
      "multisportGames",
      "golfGames",
      "resolution",
    ],
  ],
  [
    "Finishes",
    [
      "displayPreference",
      "additionalDisplays",
      "additionalDisplayCount",
      "noiseReduction",
      "seating",
      "turf",
      "turfWidthInches",
      "turfDepthInches",
      "appearance",
      "sunlight",
      "sunlightBlockable",
      "indoorLight",
    ],
  ],
  [
    "Budget & install",
    [
      "budget",
      "budgetIncludesInstall",
      "installation",
      "electrical",
      "diyExperience",
    ],
  ],
  [
    "Historical answers (if supplied)",
    [
      "floorBuildup",
      "monitorPreference",
      "coursePlay",
      "gaming",
      "secondaryDisplay",
      "sound",
      "putting",
      "ambientLight",
    ],
  ],
];
const friendly = (value: unknown) =>
  String(value || "Not answered").replaceAll("_", " ");

export default function Home() {
  installStaticApiShim();
  const [boot, setBoot] = useState<Boot>();
  const [project, setProject] = useState<Project>();
  const [configs, setConfigs] = useState<Configuration[]>([]);
  const [tab, setTab] = useState("projects");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [operatorReady, setOperatorReady] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [attemptedEmail, setAttemptedEmail] = useState("");
  const [signedInEmail, setSignedInEmail] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [role, setRole] = useState<"owner" | "operator">("operator");
  const [mailboxEmail, setMailboxEmail] = useState("");
  const visible = useMemo(
    () =>
      boot?.projects.filter(
        (p) =>
          (status === "All" || p.status === status) &&
          `${p.customerName} ${p.email} ${p.location}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ) || [],
    [boot, status, query],
  );
  const selected = useMemo(
    () => configs.find((c) => c.id === project?.selectedConfigId) || configs[0],
    [configs, project],
  );
  const openWorkspace = useCallback(async () => {
    const client = supabase();
    const { data: { session } } = await client.auth.getSession();
    if (!session) return;
    const email = session.user.email || "this account";
    setSignedInEmail(email);
    const { data: profile, error } = await client
      .from("profiles")
      .select("role,active")
      .eq("id", session.user.id)
      .maybeSingle();
    if (error) throw new Error("We could not verify this account's workspace access. Please try again.");
    if (!profile?.active || !["owner", "operator"].includes(profile.role)) {
      setAccessError(`Signed in as ${email}, but this account has not been approved for the operator workspace.`);
      return;
    }
    setRole(profile.role as "owner" | "operator");
    const data = await cloudBootstrap();
    setBoot(data);
    setOperatorReady(true);
    // Gmail is optional. A failure here must not lock an approved teammate out.
    try {
      const mailbox = await getMyEmail();
      setMailboxEmail(mailbox.email);
    } catch {
      setMailboxEmail("");
      setMessage("Your Gmail connection could not be checked. The workspace is still available; open Connections to try again.");
    }
  }, []);
  useEffect(() => {
    if (!supabaseConfigured) return;
    if (isPasswordSetupLink(window.location)) {
      // Constructing the client processes Supabase's verified URL fragment before
      // the user submits their newly chosen password.
      void supabase().auth.getSession().catch(() => undefined);
      setAuthMode("choose-password");
      return;
    }
    void openWorkspace().catch((e) => setAccessError(e instanceof Error ? e.message : "Unable to open the operator workspace."));
  }, [openWorkspace]);
  async function signIn(credentials: { email: string; password: string }) {
    const { email, password } = credentials;
    setAttemptedEmail(email);
    setAccessError("");
    setAuthNotice("");
    if (!email || !password) {
      setAccessError("Enter both email and password.");
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === "sign-up") {
        if (password.length < 8) {
          setAccessError("Use a password of at least 8 characters.");
          return;
        }
        const { data, error } = await supabase().auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) await openWorkspace();
        else setAuthNotice(`Check ${email} for the verification link, then return here to sign in.`);
        return;
      }
      const { error } = await supabase().auth.signInWithPassword({ email, password });
      if (error) {
        setAccessError(/invalid login/i.test(error.message)
          ? `Unable to sign in as ${email}. Check the email and password, or use Forgot password.`
          : `Unable to sign in as ${email}: ${error.message}`);
        return;
      }
      await openWorkspace();
    } catch (e) {
      setAccessError(`Unable to sign in as ${email}: ${e instanceof Error ? e.message : "please try again."}`);
    } finally {
      setAuthBusy(false);
    }
  }
  async function requestPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { email } = credentialsFromForm(new FormData(event.currentTarget));
    setAttemptedEmail(email);
    setAccessError("");
    setAuthNotice("");
    if (!email) { setAccessError("Enter the email address for the account you want to recover."); return; }
    setAuthBusy(true);
    try {
      const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: recoveryRedirectUrl(window.location) });
      if (error) throw error;
      setAuthNotice(`If ${email} has an account, a password-recovery link has been sent there.`);
    } catch (e) {
      setAccessError(`Could not send a recovery link to ${email}: ${e instanceof Error ? e.message : "please try again."}`);
    } finally { setAuthBusy(false); }
  }
  async function choosePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") || "");
    setAccessError("");
    if (password.length < 8) { setAccessError("Use a password of at least 8 characters."); return; }
    setAuthBusy(true);
    try {
      const { data: { session } } = await supabase().auth.getSession();
      if (!session) throw new Error("This password link is missing or has expired. Request a new recovery link and open it in this browser.");
      const { error } = await supabase().auth.updateUser({ password });
      if (error) throw error;
      if (isPasswordSetupLink(window.location)) window.history.replaceState({}, document.title, recoveryRedirectUrl(window.location));
      setAuthNotice("Password saved. Opening your workspace…");
      await openWorkspace();
    } catch (e) {
      setAccessError(e instanceof Error ? e.message : "Could not save the new password. Open the newest link and try again.");
    } finally { setAuthBusy(false); }
  }
  async function signOut() {
    setAuthBusy(true);
    const { error } = await supabase().auth.signOut();
    setAuthBusy(false);
    if (error) { setAccessError(error.message); return; }
    setBoot(undefined); setProject(undefined); setMailboxEmail(""); setSignedInEmail(""); setAttemptedEmail(""); setOperatorReady(false); setAccessError(""); setAuthNotice("Signed out. Sign in with an email and password to test a fresh session."); setAuthMode("sign-in");
  }
  if (!supabaseConfigured)
    return (
      <main className="authPage">
        <div className="authCard">
          <h1>Not connected yet</h1>
          <p>
            Add the two public Supabase values to the GitHub Actions secrets,
            then publish again.
          </p>
        </div>
      </main>
    );
  if (!operatorReady)
    return (
      <main className="authPage">
        <div className="authCard">
          <div className="authBrand">
            <span>IGS</span>
            <div>
              <b>INDOOR GOLF</b>
              <small>QUOTE BUILDER</small>
            </div>
          </div>
          <div>
            <h1>{authMode === "sign-up" ? "Create your account" : authMode === "request-reset" ? "Reset your password" : authMode === "choose-password" ? "Choose your password" : "Sign in"}</h1>
            <p>
              {authMode === "sign-up"
                ? "Choose a password. The owner then gives you access."
                : authMode === "request-reset"
                  ? "We will email a verified link so you can choose a new password."
                  : authMode === "choose-password"
                    ? "This verified link lets you set a password for your account."
                    : "Operator workspace"}
            </p>
          </div>
          {signedInEmail && <p className="signedInAs">Signed in as <b>{signedInEmail}</b></p>}
          {authMode === "request-reset" ? (
            <form onSubmit={requestPasswordReset}>
              <label>Email<input name="email" type="email" autoComplete="username" required /></label>
              <button className="primary" type="submit" disabled={authBusy}>Send recovery link</button>
              <button type="button" className="linkButton" onClick={() => { setAuthMode("sign-in"); setAccessError(""); setAuthNotice(""); }}>Back to sign in</button>
            </form>
          ) : authMode === "choose-password" ? (
            <form onSubmit={choosePassword}>
              <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
              <button className="primary" type="submit" disabled={authBusy}>Save password</button>
            </form>
          ) : (
            <form onSubmit={(event) => { event.preventDefault(); void signIn(credentialsFromForm(new FormData(event.currentTarget))); }}>
              <label>Email<input name="email" type="email" autoComplete="username" required /></label>
              <label>Password<input name="password" type="password" autoComplete={authMode === "sign-up" ? "new-password" : "current-password"} required /></label>
              <button className="primary" type="submit" disabled={authBusy}>{authMode === "sign-up" ? "Create account" : "Sign in"}</button>
              {authMode === "sign-in" && <button type="button" className="linkButton" onClick={() => { setAuthMode("request-reset"); setAccessError(""); setAuthNotice(""); }}>Forgot password?</button>}
              <button type="button" className="linkButton" onClick={() => { setAuthMode(authMode === "sign-up" ? "sign-in" : "sign-up"); setAccessError(""); setAuthNotice(""); }}>
                {authMode === "sign-up" ? "I already have an account" : "New here? Create an account"}
              </button>
            </form>
          )}
          {attemptedEmail && accessError && <p className="attemptedEmail">Attempted email: <b>{attemptedEmail}</b></p>}
          {accessError && <p className="formError" role="alert">{accessError}</p>}
          {authNotice && <p className="formNotice" role="status">{authNotice}</p>}
          {signedInEmail && !operatorReady && <button type="button" className="linkButton" onClick={() => void signOut()} disabled={authBusy}>Sign out</button>}
          <p className="customerAuthLink">
            Are you a customer? <a href="./customer/">Open the questionnaire</a>
          </p>
        </div>
      </main>
    );
  async function save(next = project) {
    if (!next) return null;
    try {
      const data = await saveCloudProject(next);
      setProject(data);
      setBoot(
        (b) =>
          b && {
            ...b,
            projects: b.projects.map((x) => (x.id === data.id ? data : x)),
          },
      );
      setMessage("Review saved.");
      return data;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save changes.");
      return null;
    }
  }
  async function remove(id: string, name: string) {
    if (
      !window.confirm(
        `Delete ${name}? This removes the project, saved revisions, and history.`,
      )
    )
      return;
    try {
      await deleteCloudProject(id);
      setBoot(
        (b) => b && { ...b, projects: b.projects.filter((p) => p.id !== id) },
      );
      if (project?.id === id) {
        setProject(undefined);
        setConfigs([]);
        setTab("projects");
      }
      setMessage(`${name} deleted.`);
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Could not delete the project.",
      );
    }
  }
  async function recommend() {
    if (!project) return;
    if (!(await save())) return;
    setConfigs(recommendations(project.intake));
    setTab("review");
  }
  function choose(config: Configuration) {
    if (!project) return;
    setProject({
      ...project,
      selectedConfigId: config.id,
      status:
        config.feasibility === "excluded"
          ? "Needs review"
          : "Ready for customer",
    });
    setMessage(
      `${config.name} chosen. Save the review, approve the visual, then send.`,
    );
  }
  async function send() {
    if (!project || !selected) return;
    if (!mailboxEmail) {
      setTab("connections");
      setMessage(
        "Connect your Gmail mailbox in Connections before sending a proposal.",
      );
      return;
    }
    if (
      !window.confirm(
        `Send the approved proposal from ${mailboxEmail} to ${project.email}? This sends a real email.`,
      )
    )
      return;
    try {
      const saved = await save({
        ...project,
        design: { ...(project.design || {}), approvedConfiguration: selected },
      });
      if (!saved) return;
      const data = await sendCloudProposal(saved);
      setProject(data);
      setBoot(
        (b) =>
          b && {
            ...b,
            projects: b.projects.map((x) => (x.id === data.id ? data : x)),
          },
      );
      setMessage(
        `Approved proposal sent from ${mailboxEmail} to ${data.email}.`,
      );
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Could not send the proposal.",
      );
    }
  }
  async function copyQuestionnaireLink() {
    try {
      await navigator.clipboard.writeText(
        new URL("./customer/", window.location.href).toString(),
      );
      setMessage("Public questionnaire link copied.");
    } catch {
      setMessage(
        "Could not copy the link. Open Customer self-service and copy the address from your browser.",
      );
    }
  }
  const inProject = ["intake", "review", "visual", "proposal"].includes(tab);
  const nav: [string, string][] = [
    ["projects", "Projects"],
    ["questionnaire", "Copy questionnaire link"],
    ["connections", "Connections"],
    ...(role === "owner"
      ? ([["settings", "Settings"]] as [string, string][])
      : []),
  ];
  return (
    <main>
      <aside>
        <div className="brand">
          <span>IGS</span>
          <div>
            INDOOR GOLF
            <br />
            <small>SIMULATOR QUOTE BUILDER</small>
          </div>
        </div>
        <a className="customerLink" href="./customer/">
          <strong>Customer self-service</strong>
          <small>Share the complete guided intake →</small>
        </a>
        <p className="navCaption">OPERATOR WORKSPACE</p>
        <nav>
          {nav.map(([id, name]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="sidefoot">
          <span className="dot" />{" "}
          {boot?.catalogMode || "Opening local data..."}
          <br />
          <small>Nothing sends without operator approval</small>
        </div>
      </aside>
      <section className="workspace">
        <header>
          <div>
            <p className="eyebrow">
              {inProject ? "CUSTOMER PROJECT" : "OPERATOR WORKSPACE"}
            </p>
            <h1>
              {inProject
                ? project?.customerName
                : tab === "settings"
                  ? "Settings"
                  : tab === "questionnaire"
                    ? "Copy questionnaire link"
                    : tab === "connections"
                      ? "Connections"
                      : "Customer projects"}
            </h1>
            <p className="muted">
              {inProject && project
                ? `${project.status} · revision ${project.revision}`
                : tab === "settings"
                  ? "Owner-only workspace controls."
                  : tab === "connections"
                    ? "Personal Gmail and workspace OpenAI."
                    : "Review what customers submit, then approve what gets sent."}
            </p>
          </div>
          <div className="headerActions">
            <span className="signedInAs">Signed in as <b>{signedInEmail}</b></span>
            <button type="button" className="secondary" onClick={() => void signOut()} disabled={authBusy}>
              Sign out
            </button>
            {inProject && project && (
              <button className="primary" onClick={() => save()}>
                Save review
              </button>
            )}
          </div>
        </header>
        {message && (
          <div className="toast">
            {message}
            <button onClick={() => setMessage("")}>×</button>
          </div>
        )}
        {inProject && (
          <ProjectSteps
            active={tab}
            go={setTab}
            back={() => setTab("projects")}
          />
        )}
        {tab === "projects" && (
          <Projects
            projects={visible}
            total={boot?.projects.length || 0}
            query={query}
            status={status}
            setQuery={setQuery}
            setStatus={setStatus}
            copyLink={copyQuestionnaireLink}
            open={(p) => {
              setProject(p);
              setConfigs([]);
              setTab("intake");
            }}
            remove={remove}
          />
        )}
        {tab === "questionnaire" && (
          <Questionnaire copy={copyQuestionnaireLink} />
        )}
        {tab === "intake" && (
          <CustomerReview
            project={project}
            setProject={setProject}
            save={() => save()}
            recommend={recommend}
          />
        )}
        {tab === "review" && (
          <Setups
            configs={configs}
            selected={selected}
            catalog={boot?.catalog || []}
            choose={choose}
            toProposal={() => setTab("proposal")}
          />
        )}
        {tab === "visual" && (
          <Visual
            project={project}
            setProject={setProject}
            save={() => save()}
          />
        )}
        {tab === "proposal" && (
          <Proposal
            project={project}
            selected={selected}
            catalog={boot?.catalog || []}
            setProject={setProject}
            save={() => save()}
            send={send}
            sender={mailboxEmail}
          />
        )}
        {tab === "connections" && (
          <Connections role={role} onMailboxChange={setMailboxEmail} />
        )}
        {tab === "settings" && role === "owner" && <Settings />}
      </section>
    </main>
  );
}

function ProjectSteps({
  active,
  go,
  back,
}: {
  active: string;
  go: (step: string) => void;
  back: () => void;
}) {
  const steps: [
    [string, string, string],
    [string, string, string],
    [string, string, string],
    [string, string, string],
  ] = [
    ["intake", "1", "Review answers"],
    ["review", "2", "Choose setup"],
    ["visual", "3", "Approve visual"],
    ["proposal", "4", "Approve & send"],
  ];
  return (
    <div className="projectSteps">
      <button className="backProjects" onClick={back}>
        ← All projects
      </button>
      <div className="stepList">
        {steps.map(([id, number, label]) => (
          <button
            key={id}
            className={active === id ? "active" : ""}
            onClick={() => go(id)}
          >
            <span>{number}</span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Projects({
  projects,
  total,
  query,
  status,
  setQuery,
  setStatus,
  copyLink,
  open,
  remove,
}: {
  projects: Project[];
  total: number;
  query: string;
  status: string;
  setQuery: (v: string) => void;
  setStatus: (v: string) => void;
  copyLink: () => void;
  open: (p: Project) => void;
  remove: (id: string, name: string) => void;
}) {
  return (
    <div className="panel projectDashboard">
      <div className="panelTitle">
        <div>
          <p className="eyebrow">SHARED PIPELINE</p>
          <h2>All customer projects</h2>
        </div>
        <button className="primary prominentLink" onClick={copyLink}>
          Copy questionnaire link
        </button>
      </div>
      <p className="shareHint">
        The public questionnaire creates a project here. Every approved teammate
        works from the same list.
      </p>
      <div className="projectSummary">
        <div>
          <small>Total projects</small>
          <b>{total}</b>
        </div>
        <div>
          <small>Needs review</small>
          <b>{projects.filter((p) => p.status === "Needs review").length}</b>
        </div>
        <div>
          <small>Ready to send</small>
          <b>
            {projects.filter((p) => p.status === "Ready for customer").length}
          </b>
        </div>
      </div>
      <div className="projectFilters">
        <input
          aria-label="Search projects"
          placeholder="Search name, email, or location"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Filter projects by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option>All</option>
          <option>Draft</option>
          <option>Needs review</option>
          <option>Ready for customer</option>
          <option>Sent</option>
          <option>Accepted</option>
          <option>Design ready</option>
        </select>
        <span>
          {projects.length} of {total}
        </span>
      </div>
      <div className="projectGrid">
        {projects.map((p) => (
          <article key={p.id} className="projectCard">
            <button className="projectOpen" onClick={() => open(p)}>
              <span className="status">{p.status}</span>
              <h3>{p.customerName}</h3>
              <p>{p.location || "Location not entered"}</p>
              <small>
                {p.email || "No email"} · Updated{" "}
                {new Date(p.updatedAt).toLocaleDateString()}
              </small>
            </button>
            <button
              className="deleteProject"
              aria-label={`Delete ${p.customerName}`}
              onClick={() => remove(p.id, p.customerName)}
            >
              Delete
            </button>
          </article>
        ))}
        {!total && (
          <div className="empty">
            <h3>No customer projects yet</h3>
            <p>
              Copy the public questionnaire link to share it. Completed answers
              appear here for your review.
            </p>
          </div>
        )}
        {!!total && !projects.length && (
          <div className="empty">
            <h3>No matching projects</h3>
            <p>Try a different search or status filter.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function CustomerReview({
  project,
  setProject,
  save,
  recommend,
}: {
  project?: Project;
  setProject: (p: Project) => void;
  save: () => void;
  recommend: () => void;
}) {
  if (!project)
    return (
      <div className="empty">
        <h3>Open a customer project</h3>
        <p>
          Choose a project from the list after the customer submits their
          intake.
        </p>
      </div>
    );
  const change = (key: string, value: string) =>
    setProject({ ...project, intake: { ...project.intake, [key]: value } });
  return (
    <div className="intakePage">
      <div className="intakeHero">
        <div>
          <p className="eyebrow">CUSTOMER-SUBMITTED BRIEF</p>
          <h2>Review, do not re-enter.</h2>
          <p>
            The customer owns the answers. Check the important facts, correct
            only a verified detail, then generate the setup choices.
          </p>
        </div>
        <div className="measureHint">
          <b>Approval checklist</b>
          <span>
            Room dimensions · handedness · budget intent · photo / concept.
          </span>
        </div>
      </div>
      <section className="panel profilePanel">
        <p className="eyebrow">CONTACT & REQUEST</p>
        <h2>{project.customerName}</h2>
        <div className="answerGrid">
          <Answer label="Email" value={project.email} />
          <Answer label="Phone" value={project.phone} />
          <Answer label="Location" value={project.location} />
          <Answer label="Timeline" value={project.timeline} />
        </div>
        {project.notes && (
          <div className="notice">
            <b>Customer notes</b>
            <br />
            {project.notes}
          </div>
        )}
        <label>
          Operator review note
          <textarea
            value={project.approvalNote || ""}
            onChange={(e) =>
              setProject({ ...project, approvalNote: e.target.value })
            }
            placeholder="Verified measurements, follow-up needed, or changes agreed with the customer..."
          />
        </label>
      </section>
      <div className="intakeGrid">
        {groups.map(([title, keys]) => (
          <section className="panel" key={title}>
            <p className="eyebrow">CUSTOMER ANSWERS</p>
            <h2>{title}</h2>
            <div className="answerGrid">
              {keys.map((key) => (
                <Answer
                  key={key}
                  label={labels[key]}
                  value={project.intake[key]}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <details className="panel correction">
        <summary>Correct a verified room detail</summary>
        <p>
          Use only after confirming it with the customer. Record why in the
          operator review note above.
        </p>
        <div className="form two">
          {[
            "clearHeightInches",
            "widthInches",
            "depthInches",
            "handedness",
          ].map((key) => (
            <label key={key}>
              {labels[key]}
              <input
                value={String(project.intake[key] || "")}
                onChange={(e) => change(key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </details>
      <div className="panel intakeFooter">
        <div>
          <h3>Ready to choose a setup?</h3>
          <p>
            Unknown room geometry stays in Needs review. The system will not
            mark a fit verified from a photo alone.
          </p>
        </div>
        <div>
          <button className="secondary" onClick={save}>
            Save review
          </button>
          <button className="primary" onClick={recommend}>
            Generate setup choices →
          </button>
        </div>
      </div>
    </div>
  );
}
function Answer({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <small>{label}</small>
      <b>{friendly(value)}</b>
    </div>
  );
}

function Setups({
  configs,
  selected,
  catalog,
  choose,
  toProposal,
}: {
  configs: Configuration[];
  selected?: Configuration;
  catalog: Product[];
  choose: (c: Configuration) => void;
  toProposal: () => void;
}) {
  if (!configs.length)
    return (
      <div className="empty">
        <h3>No setup choices yet</h3>
        <p>
          Open the customer brief and choose Generate setup choices when you are
          ready.
        </p>
      </div>
    );
  return (
    <div>
      <div className="panelTitle">
        <div>
          <p className="eyebrow">SETUP REVIEW</p>
          <h2>Choose one customer-ready path</h2>
          <p className="muted">
            Hard room geometry is checked before preferences. Review flags
            cannot be overridden by a sales note.
          </p>
        </div>
        {selected && (
          <button className="primary" onClick={toProposal}>
            Continue to approval →
          </button>
        )}
      </div>
      <div className="configGrid">
        {configs.map((c) => (
          <article
            key={c.id}
            className={`config ${selected?.id === c.id ? "chosen" : ""}`}
          >
            <div className="configHead">
              <span className={`pill ${c.feasibility}`}>
                {c.feasibility.replace("_", " ")}
              </span>
              <h3>{c.name}</h3>
              <strong>
                {money(c.knownTotalCents)} <small>known equipment</small>
              </strong>
            </div>
            <p>{c.reason}</p>
            <ul>
              {c.rules.map((r) => (
                <li key={r.id} className={r.outcome}>
                  <b>{r.title}</b>
                  <br />
                  {r.detail}
                </li>
              ))}
            </ul>
            <details>
              <summary>Included items and pending costs</summary>
              <ul>
                {c.productIds.map((id) => (
                  <li key={id}>
                    {catalog.find((x) => x.id === id)?.displayName}
                  </li>
                ))}
                {c.pending.map((x) => (
                  <li key={x} className="review">
                    Pending: {x}
                  </li>
                ))}
              </ul>
            </details>
            <button
              className={selected?.id === c.id ? "secondary" : "primary"}
              disabled={c.feasibility === "excluded"}
              onClick={() => choose(c)}
            >
              {selected?.id === c.id ? "Chosen" : "Choose this setup"}
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

function Visual({
  project,
  setProject,
  save,
}: {
  project?: Project;
  setProject: (p: Project) => void;
  save: () => void;
}) {
  const [comment, setComment] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  if (!project)
    return (
      <div className="empty">
        <h3>Open a customer project</h3>
        <p>
          The customer can optionally submit a room photo and concept request.
        </p>
      </div>
    );
  const activeProject: Project = project;
  const d = activeProject.design || {};
  const concept =
    typeof d.roomConceptImage === "string" ? d.roomConceptImage : "";
  const source = typeof d.roomSourcePath === "string" ? d.roomSourcePath : "";
  async function retry() {
    if (!source) {
      setError(
        "The customer did not submit the source room photo, so this concept cannot be retried.",
      );
      return;
    }
    setWorking(true);
    setError("");
    try {
      const r = await retryRoomConcept(source, comment);
      setProject({
        ...activeProject,
        design: {
          ...d,
          roomConceptPath: r.conceptPath,
          roomConceptImage: r.conceptUrl,
          roomConceptComment: comment,
          roomConceptCustomerApproved: "no",
        },
        previewChoice: "none",
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not create a new room concept.",
      );
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="twoCol">
      <section className="panel">
        <p className="eyebrow">CUSTOMER VISUAL</p>
        <h2>{concept ? "AI room concept" : "No concept submitted"}</h2>
        <p className="muted">
          This is a visual planning aid only. It does not verify fit, electrical
          requirements, or installation details.
        </p>
        {concept ? (
          <div
            className="preview"
            style={{ backgroundImage: `url(${concept})` }}
          >
            <div className="screenOverlay">
              <span>
                AI ROOM CONCEPT
                <br />
                <small>review before sending</small>
              </span>
            </div>
          </div>
        ) : (
          <div className="photoBlank">
            The customer did not request a room concept.
          </div>
        )}
      </section>
      <section className="panel accent">
        <p className="eyebrow">OPERATOR ACTION</p>
        <h2>Approve or retry</h2>
        <p>
          Customer comment: <b>{String(d.roomConceptComment || "None")}</b>
        </p>
        <label>
          <input
            type="checkbox"
            checked={activeProject.previewChoice === "approved"}
            onChange={(e) =>
              setProject({
                ...activeProject,
                previewChoice: e.target.checked ? "approved" : "none",
              })
            }
          />{" "}
          I approve this as a preliminary visual for the current quote.
        </label>
        {source && (
          <>
            <hr />
            <label>
              Retry instructions
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Example: keep the door clear and make the space brighter."
              />
            </label>
            <button
              className="secondary wide"
              disabled={working}
              onClick={retry}
            >
              {working
                ? "Creating a new concept..."
                : "Retry image with changes"}
            </button>
          </>
        )}
        {error && <p className="formError">{error}</p>}
        <button className="primary wide" onClick={save}>
          Save visual approval
        </button>
        <div className="notice">
          A new concept resets approval. Save it, review it, then check approval
          again.
        </div>
      </section>
    </div>
  );
}

function Proposal({
  project,
  selected,
  catalog,
  setProject,
  save,
  send,
  sender,
}: {
  project?: Project;
  selected?: Configuration;
  catalog: Product[];
  setProject: (p: Project) => void;
  save: () => void;
  send: () => void;
  sender: string;
}) {
  if (!project || !selected)
    return (
      <div className="empty">
        <h3>Select a setup first</h3>
        <p>
          Generate setup choices, choose one, then return here for the final
          approval and send.
        </p>
      </div>
    );
  const visualApproved = project.previewChoice === "approved";
  const excluded = selected.feasibility === "excluded";
  return (
    <div className="twoCol proposal">
      <section className="panel">
        <p className="eyebrow">CUSTOMER PROPOSAL</p>
        <h2>{selected.name}</h2>
        <div className="estimate">
          <span>Known equipment subtotal</span>
          <strong>{money(selected.knownTotalCents)}</strong>
        </div>
        <p>{selected.reason}</p>
        <h3>Included equipment</h3>
        <ul>
          {selected.productIds.map((id) => {
            const p = catalog.find((x) => x.id === id);
            return (
              <li key={id}>
                {p?.displayName}
                <span>{p?.priceCents ? money(p.priceCents) : "Pending"}</span>
              </li>
            );
          })}
        </ul>
        <h3>Still pending</h3>
        <ul className="pending">
          {selected.pending.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <label>
          Final operator note
          <textarea
            value={project.approvalNote || ""}
            onChange={(e) =>
              setProject({ ...project, approvalNote: e.target.value })
            }
            placeholder="Limits, verified changes, or final review notes..."
          />
        </label>
      </section>
      <section className="panel accent">
        <p className="eyebrow">FINAL APPROVAL</p>
        <h2>Approve, then send</h2>
        <div className="notice">
          <b>Visual:</b>{" "}
          {visualApproved
            ? "Operator approved"
            : "No approved visual will be sent"}
          <br />
          <b>From:</b>{" "}
          {sender || "Connect your Gmail mailbox in Connections before sending."}
          <br />
          <b>Reply-to:</b> {sender || "Not connected"}
          <br />
          <b>Email:</b> The email sends only after the confirmation prompt.
        </div>
        <label>
          Status
          <select
            value={project.status}
            onChange={(e) =>
              setProject({
                ...project,
                status: e.target.value as Project["status"],
              })
            }
          >
            <option>Draft</option>
            <option>Needs review</option>
            <option>Ready for customer</option>
            <option>Sent</option>
            <option>Accepted</option>
            <option>Design ready</option>
          </select>
        </label>
        <button className="secondary wide" onClick={save}>
          Save approval state
        </button>
        <button
          className="primary wide"
          disabled={
            excluded ||
            project.status !== "Ready for customer" ||
            !project.email ||
            !sender
          }
          onClick={send}
        >
          Send approved proposal by email
        </button>
        <p className="quiet">
          Set status to Ready for customer and save before sending. The
          confirmation prompt is the final gate. If Gmail delivery is uncertain,
          the project remains Sent to prevent an automatic resend.
        </p>
      </section>
    </div>
  );
}

function Questionnaire({ copy }: { copy: () => void }) {
  return (
    <div className="panel">
      <p className="eyebrow">CUSTOMER OUTREACH</p>
      <h2>Copy questionnaire link</h2>
      <p className="shareHint">
        This is the public questionnaire. Customers can open it directly; no
        account, email invitation, or private token is required.
      </p>
      <button className="primary" onClick={copy}>
        Copy questionnaire link
      </button>
    </div>
  );
}
