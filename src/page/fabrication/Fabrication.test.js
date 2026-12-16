import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { useSelector } from "react-redux";
import { useActions } from "../../app/use-Actions";
import { initialState } from "../../reducers/CalcReducer";
import Fabrication from "./Fabrication";

jest.mock("react-redux", () => ({
  useDispatch: () => jest.fn(),
  useSelector: jest.fn(),
}));
jest.mock("react-router-dom", () => ({ useParams: () => ({}) }));
jest.mock("axios", () => ({}));
jest.mock("../../api", () => ({ storageServiceConfig: { API_URL: "" } }));
jest.mock("../../app/use-Actions", () => ({ useActions: jest.fn() }));
jest.mock("./Part2", () => () => null);
jest.mock("./Part3", () => () => null);
jest.mock("../../components", () => ({
  Container: ({ children }) => <div>{children}</div>,
  Layout: ({ children }) => <div>{children}</div>,
  FlexContainer: ({ children }) => <div>{children}</div>,
  FilledBtn: () => null,
  TextTypo: ({ text }) => <span>{text}</span>,
  CustomInput: ({ label, value, onChange }) => (
    <input aria-label={label} value={value ?? ""} onChange={onChange} />
  ),
}));

test("keeps a custom radiator width after Calculate and sends it to Generate 3D", () => {
  const designId = "100k-12345";
  const calc = {
    ...initialState,
    twoWindings: {
      ...initialState.twoWindings,
      data: {
        ...initialState.twoWindings.data,
        designId,
        tankAndOilFormulas: { radiatorWidth: 226 },
      },
    },
    generate3d: { data: { blob: `/models/${designId}.glb` } },
  };
  const state = {
    calc,
    entity: { entity: { drawingsStatus: { data: { data: [] } } } },
  };
  useSelector.mockImplementation((selector) => selector(state));
  const actions = { addCalc: jest.fn(), fetchEntity: jest.fn(), generate3DRequest: jest.fn() };
  useActions.mockReturnValue(actions);

  const { rerender } = render(<Fabrication />);
  const width = screen.getByRole("textbox", { name: "Rad. Width:" });
  expect(width).toHaveValue("226");
  actions.addCalc.mockClear();
  fireEvent.change(width, { target: { value: "347" } });
  fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
  const [calculatePayload] = actions.addCalc.mock.calls[0];
  expect(calculatePayload.radiator_W).toBe(347);

  state.calc = {
    ...calc,
    fabrication: {
      data: {
        ...calc.fabrication.data,
        restOfVariables: { designId },
        radiator: { radiator_W: calculatePayload.radiator_W },
      },
    },
  };
  rerender(<Fabrication />);

  expect(screen.getByRole("textbox", { name: "Rad. Width:" })).toHaveValue("347");
  fireEvent.click(screen.getByRole("button", { name: "Generate 3D" }));
  expect(actions.generate3DRequest).toHaveBeenCalledWith(
    expect.objectContaining({ radiator_W: 347 }),
    expect.objectContaining({ fileName: designId }),
    "generate3d"
  );
});
