import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PrivateRoutes from "./components/privateRoute/PrivateRoute";
import SignUp from "./components/signup/Signup";
import { getApi, postApi } from "./api";

jest.mock("./api", () => ({ getApi: jest.fn(), postApi: jest.fn() }));

function visit(role, productAllowed = true, status = "ACTIVE", extra = {}, companies = [], path = "/signUp") {
  sessionStorage.clear();
  if (role) sessionStorage.setItem("idToken", "session");
  getApi.mockImplementation(async path => ({
    data: path === "/auth/access" ? { role, productAllowed, subscriptionStatus: status, graceDaysRemaining: 3, ...extra } : companies
  }));
  render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<div>Login screen</div>} />
      <Route element={<PrivateRoutes />}>
        <Route path="/multiwindings/:id" element={<div>Multi sheet</div>} />
        <Route path="/home" element={<div>Workspace</div>} />
        <Route path="/signUp" element={<SignUp />} />
      </Route>
    </Routes>
  </MemoryRouter>);
}

test("anonymous visitors cannot reach company registration", () => {
  visit(null);
  expect(screen.getByText("Login screen")).toBeInTheDocument();
});
test("a customer navigating directly to registration is redirected", async () => {
  visit("CUSTOMER");
  expect(await screen.findByText("Workspace")).toBeInTheDocument();
  expect(screen.queryByText("Manage Subscriptions")).toBeNull();
});
test("admins can register companies", async () => {
  visit("ADMIN");
  expect(await screen.findByText("Manage Subscriptions")).toBeInTheDocument();
  expect(screen.getByRole("heading", {name: "Registered companies"})).toBeInTheDocument();
  const type = screen.getByRole("combobox", {name: "User Type"});
  expect(type).toHaveValue("CUSTOMER");
  fireEvent.change(type, { target: { value: "ADMIN" } });
  expect(screen.queryByLabelText("Start date")).toBeNull();
  expect(screen.queryByLabelText("Expiry date")).toBeNull();
  fireEvent.change(type, { target: { value: "CUSTOMER" } });
  expect(screen.getByLabelText("Start date")).toBeRequired();
  expect(screen.getByLabelText("Expiry date")).toBeRequired();
  expect(screen.getByLabelText("Plan")).toHaveValue("Standard");
  expect(screen.getByLabelText("Voltage")).toHaveValue("11kV");
  expect(screen.queryByLabelText("Transformer ID")).toBeNull();
  fireEvent.change(type, { target: { value: "ADMIN" } });
  postApi.mockResolvedValueOnce({ data: { verificationSent: true } });
  fireEvent.submit(type.form);
  const payload = postApi.mock.calls[0][1];
  expect(payload.userType).toBe("ADMIN");
  expect(payload).not.toHaveProperty("plan");
  expect(payload).not.toHaveProperty("voltage");
  expect(payload).not.toHaveProperty("startDate");
  expect(payload).not.toHaveProperty("endDate");
  expect(await screen.findByRole("status")).toHaveTextContent("User registered");
  expect(type).toHaveValue("CUSTOMER");
});
test("Premium registration sends a customer plan without a voltage cap", async () => {
  visit("ADMIN");
  const plan = await screen.findByLabelText("Plan");
  fireEvent.change(plan, { target: { value: "Premium" } });
  expect(screen.queryByLabelText("Voltage")).toBeNull();
  postApi.mockResolvedValueOnce({ data: { verificationSent: true } });
  fireEvent.submit(plan.form);
  expect(postApi.mock.calls[0][1]).toMatchObject({ userType: "CUSTOMER", plan: "Premium" });
  expect(postApi.mock.calls[0][1]).not.toHaveProperty("voltage");
  expect(await screen.findByRole("status")).toHaveTextContent("User registered");
  expect(plan).toHaveValue("Standard");
});

test.each(["/signUp", "/multiwindings/new"])("Premium customers cannot open %s", async path => {
  visit("CUSTOMER", true, "ACTIVE", { plan: "Premium", unlimitedVoltage: true }, [], path);
  expect(await screen.findByText("Workspace")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Unlimited 2WDG voltage");
});

test("company search and details preserve an unfinished registration", async () => {
  const sample = { username: "sample", access: { accountStatus: "ACTIVE", subscriptionStatus: "ACTIVE" },
    plan: "Standard", startDate: "2026-01-01", endDate: "2027-01-01", audit: [], revision: 0 };
  visit("ADMIN", true, "EXEMPT", {}, [
    { ...sample, _id: "a", organization: "North Electric" },
    { ...sample, _id: "b", organization: "South Electric" },
  ]);
  expect(await screen.findByText("North Electric")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Company name"), { target: { value: "Draft" } });
  fireEvent.change(screen.getByLabelText("Search companies"), { target: { value: "south" } });
  expect(screen.queryByText("North Electric")).toBeNull();
  fireEvent.click(screen.getByText("South Electric"));
  expect(screen.getByText("Extend or renew")).toBeVisible();
  expect(screen.getByLabelText("Company name")).toHaveValue("Draft");
  expect(screen.getByText("1 Jan 2027")).toBeVisible();
  expect(screen.queryByLabelText("New expiry date")).toBeNull();
  fireEvent.click(screen.getByText("Extend or renew"));
  fireEvent.change(screen.getByLabelText("New expiry date"), { target: { value: "2028-01-01" } });
  fireEvent.click(screen.getByText("Cancel"));
  expect(screen.getByText("1 Jan 2027")).toBeVisible();
  fireEvent.click(screen.getByText("Block"));
  expect(screen.queryByLabelText("New expiry date")).toBeNull();
  expect(screen.getByLabelText("Reason")).toBeRequired();
  postApi.mockResolvedValueOnce({ data: {} });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Test" } });
  fireEvent.submit(screen.getByLabelText("Reason").form);
  expect(await screen.findByText("Company updated.")).toBeVisible();
  expect(postApi.mock.calls[0][1]).toEqual({ action: "BLOCK", reason: "Test", revision: 0 });
});

test("grace warning shows the server's countdown", async () => {
  visit("CUSTOMER", true, "GRACE_PERIOD");
  expect(await screen.findByText(/3 grace day/)).toBeInTheDocument();
});
test("expired customers only see the subscription dashboard", async () => {
  visit("CUSTOMER", false, "EXPIRED");
  expect(await screen.findByText("Subscription dashboard")).toBeInTheDocument();
  expect(screen.queryByText("Workspace")).toBeNull();
});

test("verification blocks every workspace until the email is confirmed", async () => {
  visit("CUSTOMER", false, "ACTIVE", { accessLevel: "ONBOARDING_REQUIRED", accountStatus: "PENDING_EMAIL_VERIFICATION" });
  expect(await screen.findByText("Verify your email")).toBeInTheDocument();
  expect(screen.queryByText("Workspace")).toBeNull();
  expect(screen.queryByText("Subscription dashboard")).toBeNull();
});

test("only the authenticated customer's versioned acceptance unlocks the workspace", async () => {
  visit("CUSTOMER", false, "ACTIVE", { accessLevel: "ONBOARDING_REQUIRED", accountStatus: "PENDING_TERMS_ACCEPTANCE",
    terms: {version: "sample-1", date: "2026-12-21", sections: [{title:"Privacy", text:"Test terms"}]} });
  expect(await screen.findByText("Test terms")).toBeInTheDocument();
  expect(screen.getByText("Decline")).toBeInTheDocument();
  expect(screen.queryByText("Workspace")).toBeNull();
  postApi.mockResolvedValueOnce({ data: {role:"CUSTOMER", productAllowed:true, accountStatus:"ACTIVE"} });
  fireEvent.click(screen.getByText("Accept"));
  expect(await screen.findByText("Workspace")).toBeInTheDocument();
  expect(postApi).toHaveBeenCalledWith("/auth/terms", {version:"sample-1", accepted:true}, {}, {}, "COMMON_SERVICE");
});

test.each([["ADMIN", "Multi sheet"], ["CUSTOMER", "Workspace"]])(
  "%s direct Multi Winding access", async (role, destination) => {
    visit(role, true, "ACTIVE", {}, [], "/multiwindings/new");
    expect(await screen.findByText(destination)).toBeInTheDocument();
  }
);
test.each(["ACTIVE", "PENDING", "GRACE_PERIOD", "EXPIRED"])(
  "removal eligibility for an unblocked %s customer", async subscriptionStatus => {
    visit("ADMIN", true, "EXEMPT", {}, [{
      _id: "eligibility", organization: "Eligibility test", blocked: false, audit: [],
      access: { accountStatus: "ACTIVE", subscriptionStatus },
    }]);
    await screen.findByText("Eligibility test");
    expect(Boolean(screen.queryByRole("button", { name: "Remove customer" }))).toBe(subscriptionStatus === "EXPIRED");
  }
);

test("removal requires review and matching email, and can be cancelled", async () => {
  const company = { _id: "customer1", blocked: true, username: "north", organization: "North Electric",
    email: "north@example.org", access: { accountStatus: "ACTIVE", subscriptionStatus: "ACTIVE" },
    revision: 4, audit: [] };
  visit("ADMIN", true, "EXEMPT", {}, [company]);
  fireEvent.click(await screen.findByText("Remove customer"));
  expect(screen.getByText(/saved designs and subscription history.*permanently deleted/i)).toBeVisible();
  expect(screen.queryByText("Confirm removal")).toBeNull();
  fireEvent.click(screen.getByText("Continue to confirmation"));
  fireEvent.change(screen.getByLabelText(/Type the customer's email/), { target: { value: "wrong@example.org" } });
  expect(screen.getByText("Confirm removal")).toBeDisabled();
  fireEvent.click(screen.getByText("Cancel"));
  expect(postApi).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Remove customer"));
  fireEvent.click(screen.getByText("Continue to confirmation"));
  fireEvent.change(screen.getByLabelText(/Type the customer's email/), { target: { value: company.email } });
  postApi.mockRejectedValueOnce({ response: { status: 404 } });
  fireEvent.click(screen.getByText("Confirm removal"));
  expect(await screen.findByText(/Customer removal is unavailable on this server/)).toBeVisible();
  expect(screen.getByText("North Electric", { selector: ".sub-name strong" })).toBeVisible();
  postApi.mockResolvedValueOnce({ data: { emailSent: true } });
  getApi.mockResolvedValueOnce({ data: [] });
  fireEvent.click(screen.getByText("Confirm removal"));
  expect(await screen.findByText("Customer removed. Thank-you email sent.")).toBeVisible();
  expect(postApi.mock.calls[0].slice(0, 2)).toEqual([
    "/auth/companies/customer1/remove", { revision: 4, confirmationEmail: company.email }
  ]);
  expect(await screen.findByText("No companies registered yet.")).toBeVisible();
});
