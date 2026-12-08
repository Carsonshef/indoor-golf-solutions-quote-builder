"use client";

import "./intake.css";
import "./navigation.css";
import "./projects.css";
import "./connections.css";
import "./polish.css";
import { useEffect, useMemo, useState } from "react";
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

type Boot = { catalog: Product[]; catalogMode: string; projects: Project[] };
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
  const [operatorEmail, setOperatorEmail] = useState("");
  const [operatorPassword, setOperatorPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [operatorReady, setOperatorReady] = useState(false);
  const [accessError, setAccessError] = useState("");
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
  useEffect(() => {
    if (!supabaseConfigured) return;
    async function open() {
      try {
        const client = supabase();
        const {
          data: { session },
        } = await client.auth.getSession();
        if (!session) return;
        const { data: profile, error } = await client
          .from("profiles")
          .select("role,active")
          .eq("id", session.user.id)
          .maybeSingle();
        if (
          error ||
          !profile?.active ||
          !["owner", "operator"].includes(profile.role)
        ) {
          setAccessError(
            "Your account is created. The owner now needs to give it access, then you can sign in.",
          );
          return;
        }
        setRole(profile.role as "owner" | "operator");
        const [data, mailbox] = await Promise.all([
          cloudBootstrap(),
          getMyEmail(),
        ]);
        setBoot(data);
        setMailboxEmail(mailbox.email);
        setOperatorReady(true);
      } catch (e) {
        setAccessError(
          e instanceof Error
            ? e.message
            : "Unable to open the operator workspace.",
        );
      }
    }
    open();
  }, []);
  async function signIn() {
    setAccessError("");
    try {
      const email = operatorEmail.trim();
      if (creating) {
        if (operatorPassword.length < 8) {
          setAccessError("Use a password of at least 8 characters.");
          return;
        }
        const { error } = await supabase().auth.signUp({
          email,
          password: operatorPassword,
        });
        if (error) {
          setAccessError(`Could not create the account: ${error.message}`);
          return;
        }
        window.location.reload();
        return;
      }
      const { error } = await supabase().auth.signInWithPassword({
        email,
        password: operatorPassword,
      });
      if (error) {
        setAccessError(
          /invalid login/i.test(error.message)
            ? "Wrong email or password."
            : `Sign-in failed: ${error.message}`,
        );
        return;
      }
      window.location.reload();
    } catch (e) {
      setAccessError(e instanceof Error ? e.message : "Could not sign in.");
    }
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
            <h1>{creating ? "Create your account" : "Sign in"}</h1>
            <p>
              {creating
                ? "Choose a password. The owner then gives you access."
                : "Operator workspace"}
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              signIn();
            }}
          >
            <label>
              Email
              <input
                type="email"
                autoComplete="username"
                value={operatorEmail}
                onChange={(e) => setOperatorEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={creating ? "new-password" : "current-password"}
                value={operatorPassword}
                onChange={(e) => setOperatorPassword(e.target.value)}
              />
            </label>
            {accessError && <p className="formError">{accessError}</p>}
            <button
              className="primary"
              type="submit"
              disabled={!operatorEmail || !operatorPassword}
            >
              {creating ? "Create account" : "Sign in"}
            </button>
            <button
              type="button"
              className="linkButton"
              onClick={() => {
                setCreating(!creating);
                setAccessError("");
              }}
            >
              {creating
                ? "I already have an account"
                : "New here? Create an account"}
            </button>
          </form>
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
