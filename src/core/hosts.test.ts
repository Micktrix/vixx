import { describe, expect, it } from "vitest";
import { isStudentHost, isStudentOnlyPath, isStudentPath, staffHostFor } from "./hosts";

describe("indgange", () => {
  it("genkender elevens indgang", () => {
    expect(isStudentHost("elev.vixx.dk")).toBe(true);
    expect(isStudentHost("elev.test.vixx.dk")).toBe(true);
    expect(isStudentHost("app.vixx.dk")).toBe(false);
    expect(isStudentHost("test.vixx.dk")).toBe(false);
  });

  it("finder personalets indgang", () => {
    expect(staffHostFor("elev.vixx.dk")).toBe("app.vixx.dk");
    expect(staffHostFor("elev.test.vixx.dk")).toBe("test.vixx.dk");
    expect(staffHostFor("elev.localhost")).toBe("localhost");
  });

  it("elever kan kun bruge elevens sider", () => {
    expect(isStudentPath("/")).toBe(true);
    expect(isStudentPath("/elev/kurser")).toBe(true);
    expect(isStudentPath("/q/1234")).toBe(true);
    expect(isStudentPath("/kontor")).toBe(false);
    expect(isStudentPath("/undervisning/quiz")).toBe(false);
    expect(isStudentPath("/laerer/scan/abc")).toBe(false);
    expect(isStudentPath("/elevator")).toBe(false);
    expect(isStudentOnlyPath("/elev")).toBe(true);
    expect(isStudentOnlyPath("/q/1")).toBe(false);
  });
});
