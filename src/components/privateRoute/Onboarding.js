import { useState } from "react";
import { getApi, postApi } from "../../api";
import { clearAuthTokens } from "../../api/authToken";
import { COMMON_SERVICE } from "../../constants/CommonConstants";
import "./Onboarding.css";

const send = (path, data = {}) => postApi("/auth/" + path, data, {}, {}, COMMON_SERVICE);
function leave() {
  clearAuthTokens();
  window.location.replace("/");
}

export default function Onboarding({ access, onAccess }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const verify = access.accountStatus === "PENDING_EMAIL_VERIFICATION";
  const terms = access.terms;
  async function act(action) {
    setBusy(true);
    setNotice("");
    try {
      if (action === "resend") {
        await send("resendVerification");
        setNotice("A new link was sent. Only the latest link will work.");
      } else if (action === "check") {
        const { data } = await getApi("/auth/access", COMMON_SERVICE);
        if (data.accountStatus === access.accountStatus) setNotice("Your email is still unverified. Check your inbox.");
        onAccess(data);
      } else {
        const { data } = await send("terms", { version: terms.version, accepted: action === "accept" });
        if (action === "decline") leave();
        else onAccess(data);
      }
    } catch (error) {
      const status = error.response?.status;
      setNotice(status === 429 ? "Wait one minute before requesting another link."
        : status === 409 ? "The terms or your account changed. Reload to review the latest version."
        : "Could not complete your request. Please try again.");
    } finally { setBusy(false); }
  }

  return <main className="onboarding">
    <article aria-labelledby="onboarding-heading">
      <header>
        <div className="onboarding-step">Account setup · {verify ? "1 of 2" : "2 of 2"}</div>
        <h1 id="onboarding-heading">{verify ? "Verify your email" : "Terms & Conditions"}</h1>
        {verify ? <p>Open the verification link sent to your registered email and select Verify email. The link expires after 24 hours.</p>
          : <p>{terms?.version?.startsWith("sample") && "Sample for testing · "}Version {terms?.version} · {terms?.date}</p>}
      </header>
      {!verify && <section tabIndex={0} aria-label="Terms text">
        {terms?.sections?.map(({title, text}) => <div key={title}><h2>{title}</h2><p>{text}</p></div>)}
        {!terms?.sections?.length && <p>The terms are unavailable. Please sign out and try again.</p>}
      </section>}
      <footer>
        {notice && <p role="status">{notice}</p>}
        <div>
          <button disabled={busy} className="btn btn-link" onClick={leave}>Sign out</button>
          {verify ? <>
            <button disabled={busy} className="btn btn-outline-secondary" onClick={() => act("resend")}>Resend link</button>
            <button disabled={busy} className="btn btn-primary" onClick={() => act("check")}>I've verified my email</button>
          </> : <>
            <button disabled={busy} className="btn btn-outline-secondary" onClick={() => act("decline")}>Decline</button>
            <button disabled={busy || !terms?.sections?.length} className="btn btn-primary" onClick={() => act("accept")}>Accept</button>
          </>}
        </div>
      </footer>
    </article>
  </main>;
}
