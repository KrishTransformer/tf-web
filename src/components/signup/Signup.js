import { useEffect, useState } from "react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import { FiArrowLeft, FiBriefcase, FiChevronDown, FiClock, FiPlus, FiRefreshCw, FiSearch, FiUserPlus } from "react-icons/fi";
import "./Subscriptions.css";
import { getApi, postApi } from "../../api";
import { COMMON_SERVICE } from "../../constants/CommonConstants";

const post = (path, body) => postApi("/auth/" + path, body, {}, {}, COMMON_SERVICE);
const fields = [
  ["organization", "Company name"], ["fullName", "Contact name"],
  ["startDate", "Start date", "date"], ["endDate", "Expiry date", "date"],
  ["username", "Username"], ["password", "Initial password", "password"],
  ["email", "Contact email", "email"]
];

export default function SignUp() {
  const { admin } = useOutletContext() || {};
  return admin ? <Companies /> : <Navigate to="/home" replace />;
}

function PlanSelect({ value, onChange }) {
  return (
    <label>Plan
      <select name="plan" required value={value} onChange={event => onChange(event.target.value)}>
        <option>Standard</option>
        <option>Premium</option>
      </select>
    </label>
  );
}

function VoltageSelect({ value = "11kV" }) {
  return (
    <label>Voltage
      <select name="voltage" required defaultValue={value || ""}>
        <option value="" disabled>Select voltage</option>
        <option>11kV</option><option>33kV</option>
      </select>
    </label>
  );
}

function Companies() {
  const [plan, setPlan] = useState("Standard");
  const [userType, setUserType] = useState("CUSTOMER");
  const [companies, setCompanies] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setFailed(false);
    getApi("/auth/companies", COMMON_SERVICE).then(({ data }) => {
      if (live) setCompanies(data);
    }).catch(() => { if (live) setFailed(true); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [revision]);

  async function run(task, success, missingRouteMessage) {
    setBusy(true);
    setMessage("");
    try {
      const result = await task();
      setMessage(typeof result === "string" ? result : success);
      refresh(n => n + 1);
      return true;
    } catch (error) {
      if (error.response?.status === 404 && missingRouteMessage) {
        setMessage(missingRouteMessage);
      } else {
        setMessage(error.response?.data?.message || "Request failed. Check the details and reload before retrying.");
      }
    } finally { setBusy(false); }
  }

  function register(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    if (payload.userType === "CUSTOMER" && payload.endDate < payload.startDate) return setMessage("Expiry must be on or after the start date.");
    run(async () => { const { data } = await post("signup", payload);
      form.reset();
      setPlan("Standard");
      setQuery("");
      setUserType("CUSTOMER");
      if (!data.verificationSent) return "User registered. Email delivery failed. The user can request a new link at sign-in.";
    }, "User registered. A verification link was sent to the user.");
  }

  const search = query.trim().toLowerCase();
  const visible = companies.filter(c => [c.organization, c.username, c.fullName, c.email]
    .some(value => value?.toLowerCase().includes(search)));

  return <main className="subscriptions">
    <div className="sub-page">
      <Link className="sub-back" to="/home"><FiArrowLeft /> Dashboard</Link>
      <h1>Manage Subscriptions</h1>
      {message && <div role="status" className="sub-notice">{message}</div>}
      <div className="sub-columns">
        <section className="sub-panel sub-create" aria-labelledby="register-heading">
          <h2 id="register-heading"><FiUserPlus /> Register company</h2>
          <form className="sub-fields" onSubmit={register}>
            <label>User Type
              <select name="userType" value={userType}
                onChange={event => { setUserType(event.target.value); setPlan("Standard"); }} required>
                <option value="CUSTOMER">Customer</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            {userType === "CUSTOMER" && <>
              <PlanSelect value={plan} onChange={setPlan} />
              {plan === "Standard" ? <VoltageSelect /> : <p className="sub-wide">Unlimited 2WDG voltage</p>}
            </>}
            {userType === "ADMIN" && <p className="sub-wide">Admins can register users and manage all subscriptions after email verification and acceptance of the terms.</p>}
            {fields.filter(([name]) => userType === "CUSTOMER" || !["startDate", "endDate"].includes(name)).map(([name, label, type = "text"]) => <label key={name} className={name === "email" && userType === "CUSTOMER" ? "sub-wide" : ""}>{label}
              <input name={name} type={type} required autoComplete={name === "password" ? "new-password" : "off"}
                    minLength={name === "password" ? 6 : 1} />
            </label>)}
            <div className="sub-wide sub-actions">
              <button className="sub-primary" disabled={busy}><FiPlus /> Register {userType === "ADMIN" ? "admin" : "company"}</button>
              <span>A verification link will be sent by email.</span>
            </div>
          </form>
        </section>
        <section className="sub-panel sub-directory" aria-labelledby="companies-heading">
          <div className="sub-toolbar">
            <h2 id="companies-heading"><FiBriefcase /> Registered companies
              {!loading && !failed && <span aria-hidden="true" className="sub-count">{visible.length}</span>}
            </h2>
            <button type="button" className="sub-refresh" aria-label="Refresh companies" title="Refresh companies"
              disabled={busy || loading} onClick={() => refresh(n => n + 1)}><FiRefreshCw /></button>
          </div>
          <div className="sub-search"><FiSearch /><input type="search" aria-label="Search companies"
            placeholder="Search company, contact or username" value={query} onChange={event => setQuery(event.target.value)} /></div>
          <div className="sub-list">
            {failed ? <p role="alert">Unable to load companies. Refresh to retry.</p>
              : loading && !companies.length ? <p>Loading companies…</p>
              : !visible.length ? <p>{search ? "No matching companies." : "No companies registered yet."}</p>
              : visible.map((c, i) => <Company key={c._id + ":" + c.revision} c={c} first={i === 0} busy={busy} run={run} />)}
          </div>
        </section>
      </div>
    </div>
  </main>;
}

function readable(value) {
  return String(value || "Pending").toLowerCase().replaceAll("_", " ").replace(/^./, s => s.toUpperCase());
}

function dateLabel(value) {
  if (!value) return "Pending";
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function RemoveCustomer({ customer, busy, run, cancel }) {
  const [reviewed, setReviewed] = useState(false);
  const [email, setEmail] = useState("");
  const matches = Boolean(customer.email) && email.trim() === customer.email;

  async function remove(event) {
    event.preventDefault();
    if (!reviewed || !matches || busy) return;
    const removed = await run(async () => {
      const { data } = await post("companies/" + encodeURIComponent(customer._id) + "/remove", {
        revision: customer.revision,
        confirmationEmail: email.trim(),
      });
      if (!data.emailSent) return "Customer removed. The thank-you email is queued for retry.";
    }, "Customer removed. Thank-you email sent.",
    "Customer removal is unavailable on this server. The customer was not removed.");
    if (removed) cancel();
  }

  return (
    <form className="sub-fields sub-renew sub-removal" onSubmit={remove}>
      <strong className="sub-wide">{reviewed ? "2 of 2 · Confirm removal" : "1 of 2 · Review removal"}</strong>
      <p className="sub-wide">
        Removing <strong>{customer.organization}</strong> ends account access immediately.
        All saved designs and subscription history for this customer will be permanently deleted. This cannot be undone.
        A thank-you email will go to <strong>{customer.email}</strong>.
      </p>
      {reviewed && (
        <label className="sub-wide">Type the customer's email to confirm
          <input autoFocus required type="email" autoComplete="off" value={email}
            onChange={event => setEmail(event.target.value)} />
        </label>
      )}
      <div className="sub-wide sub-actions">
        {reviewed ? (
          <button key="remove" type="submit" className="sub-remove" disabled={busy || !matches}>
            Confirm removal
          </button>
        ) : (
          <button key="review" type="button" className="sub-block" disabled={busy}
            onClick={() => setReviewed(true)}>Continue to confirmation</button>
        )}
        <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}

function Company({ c, first, busy, run }) {
  const [open, setOpen] = useState(first);
  const [action, setAction] = useState(null);
  const premium = c.plan === "Premium";
  const [renewalPlan, setRenewalPlan] = useState(premium ? "Premium" : "Standard");
  const renew = action === "RENEW";
  const changeVoltage = action === "VOLTAGE";
  const canRemove = c.blocked === true || c.access.subscriptionStatus === "EXPIRED";
  const blockLabel = c.blocked ? "Unblock" : "Block";

  async function save(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const saved = await run(() => post("companies/" + encodeURIComponent(c._id), {
      ...data, action, revision: c.revision
    }), "Company updated.");
    if (saved) setAction(null);
  }

  const status = c.blocked ? "BLOCKED" : c.access.accountStatus === "ACTIVE" ? c.access.subscriptionStatus : c.access.accountStatus;
  return <article className="sub-record">
    <button className="sub-summary" type="button" aria-expanded={open} onClick={() => { setOpen(!open); if (action === "REMOVE") setAction(null); }}>
      <span className="sub-name"><strong>{c.organization}</strong><small>{c.username} · Expires {dateLabel(c.endDate)}</small></span>
      <span className="sub-badge" data-state={status}>{readable(status)}</span>
      <FiChevronDown />
    </button>
    <div className="sub-body" hidden={!open}>
      <div className="sub-contact">{[c.fullName, c.email, c.transformerId, premium ? "Unlimited 2WDG voltage" : c.voltage].filter(Boolean).join(" · ")}</div>
      <dl className="sub-period">
        <div><dt>Plan</dt><dd>{c.plan}</dd></div>
        <div><dt>Start date</dt><dd>{dateLabel(c.startDate)}</dd></div>
        <div><dt>Expiry date</dt><dd>{dateLabel(c.endDate)}</dd></div>
        <div><dt>Terms accepted</dt><dd title={c.termsAcceptedAt}>{dateLabel(c.termsAcceptedAt)}</dd></div>
      </dl>
      {action === "REMOVE" && canRemove ? (
        <RemoveCustomer customer={c} busy={busy} run={run} cancel={() => setAction(null)} />
      ) : action && action !== "REMOVE" ? (
        <form className="sub-fields sub-renew" onSubmit={save}>
          {renew && <PlanSelect value={renewalPlan} onChange={setRenewalPlan} />}
          {(changeVoltage || (renew && renewalPlan === "Standard")) && <VoltageSelect value={c.voltage || ""} />}
          {renew && <>
            <label>New start date<input required type="date" name="startDate" defaultValue={c.startDate} /></label>
            <label>New expiry date<input required type="date" name="endDate" defaultValue={c.endDate} /></label>
          </>}
          <label className={renew ? "" : "sub-wide"}>Reason<input name="reason" required maxLength={500} /></label>
          <div className="sub-wide sub-actions">
            <button className={renew || changeVoltage ? "sub-primary" : "sub-block"} disabled={busy}>
              {renew ? "Save renewal" : changeVoltage ? "Save voltage" : "Confirm " + blockLabel.toLowerCase()}
            </button>
            <button type="button" onClick={() => setAction(null)} disabled={busy}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="sub-actions sub-default-actions">
          {!premium && <button type="button" className="sub-primary" disabled={busy} onClick={() => setAction("VOLTAGE")}>Change voltage</button>}
          <button type="button" className="sub-primary" disabled={busy} onClick={() => { setRenewalPlan(premium ? "Premium" : "Standard"); setAction("RENEW"); }}>Extend or renew</button>
          <button type="button" className="sub-block" disabled={busy}
            onClick={() => setAction(c.blocked ? "UNBLOCK" : "BLOCK")}>{blockLabel}</button>
          {canRemove && (
          <button type="button" className="sub-block" disabled={busy}
            onClick={() => setAction("REMOVE")}>Remove customer</button>
          )}
        </div>
      )}
      <details className="sub-history">
        <summary><FiClock /> History ({c.audit.length}) <FiChevronDown /></summary>
        {c.audit.slice().reverse().map((a,i) => <div key={i}>
          <time title={a.at}>{dateLabel(a.at)} · {new Date(a.at).toLocaleTimeString()}</time>
          <span>{[readable(a.action), a.reason, a.previousVoltage, a.voltage, a.previousPlan, a.previousStart, a.previousEnd, a.by].filter(Boolean).join(" · ")}</span>
        </div>)}
      </details>
    </div>
  </article>;
}
