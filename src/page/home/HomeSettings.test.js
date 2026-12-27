import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Home from "./Home";
import PrivateRoutes from "../../components/privateRoute/PrivateRoute";
import { getApi } from "../../api";

jest.mock("../../api", () => ({ getApi: jest.fn() }));
jest.mock("react-redux", () => ({ useSelector: () => ({}) }));
jest.mock("../../app/use-Actions", () => ({ useActions: () => ({ fetchEntity: jest.fn() }) }));
jest.mock("../../components", () => ({
  Layout: ({ children }) => children,
  CheckedTable: () => null,
  CustomModal: () => null,
  SearchInput: () => null,
}));

test.each(["ADMIN", "CUSTOMER"])("dashboard Settings for %s", async role => {
  sessionStorage.setItem("idToken", "sample");
  getApi.mockResolvedValue({ data: { role, productAllowed: true, subscriptionStatus: "ACTIVE" } });
  render(<MemoryRouter initialEntries={["/home"]}>
    <Routes>
      <Route element={<PrivateRoutes />}>
        <Route path="/home" element={<Home />} />
        <Route path="/signUp" element={<div>Registration page</div>} />
      </Route>
    </Routes>
  </MemoryRouter>);
  const settings = await screen.findByRole("button", { name: "Settings" });
  expect(screen.queryByText("Manage Subscriptions")).toBeNull();
  fireEvent.click(settings);
  expect(screen.getByText("Update Rates")).toBeInTheDocument();
  if (role === "ADMIN") {
    fireEvent.click(screen.getByRole("button", { name: "Manage Subscriptions" }));
    expect(await screen.findByText("Registration page")).toBeInTheDocument();
  } else {
    expect(screen.queryByText("Manage Subscriptions")).toBeNull();
  }
});
