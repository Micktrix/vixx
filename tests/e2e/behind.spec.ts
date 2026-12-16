import { expect, test } from "@playwright/test";
import { localAdmin } from "./db";
import { INSTRUCTOR, OFFICE, PASSWORD, loginOk } from "./helpers";

// Trin E15 (16. dec. 2026): "Elever der skal køres" – elever, der er bagud i forhold til deres hold, på tværs af hold.
const SCHOOL = "00000000-0000-4000-a000-000000000001";
const EMIL = "00000000-0000-4000-ad00-000000000031";
const LARS = "00000000-0000-4000-a200-000000000011";

test("en elev bagud i forhold til holdet står på listen på computeren og i lærerens app", async ({ browser }) => {
  const admin = localAdmin();
  const { data: emil } = await admin.from("students").select("team_id, course_id").eq("id", EMIL).single();
  const { data: mates } = await admin
    .from("students")
    .select("id, course_id, profiles(full_name)")
    .eq("team_id", emil!.team_id)
    .eq("course_id", emil!.course_id)
    .eq("active", true)
    .neq("id", EMIL);
  test.skip(!mates?.length, "Emils hold har ingen andre elever på samme forløb.");
  const behind = (mates![0].profiles as unknown as { full_name: string }).full_name;
  const { data: lessons } = await admin.from("school_lessons").select("id").eq("course_id", emil!.course_id).in("number", [1, 2, 3, 4]);
  // Emil har kørt 4 lektioner; resten af holdet ingen.
  const { data: rows, error } = await admin
    .from("lesson_signoffs")
    .insert(lessons!.map((l) => ({ school_id: SCHOOL, student_id: EMIL, school_lesson_id: l.id, instructor_id: LARS })))
    .select("id");
  expect(error).toBeNull();
  try {
    const office = await browser.newPage();
    await loginOk(office, OFFICE, PASSWORD);
    await office.goto("/kontor/elever");
    await office.getByRole("link", { name: "Elever der skal køres" }).click();
    const row = office.getByTestId("behind-row").filter({ hasText: behind });
    await expect(row).toContainText("lektioner efter holdet");
    await expect(office.getByTestId("behind-row").filter({ hasText: "Emil Elev" })).toHaveCount(0); // foran holdet
    await row.getByRole("link", { name: "Planlæg" }).click();
    await expect(office).toHaveURL(new RegExp(`/kontor/elever/hold/${emil!.team_id}`), { timeout: 20000 });
    await office.close();

    const teacher = await browser.newPage();
    await loginOk(teacher, INSTRUCTOR, PASSWORD);
    await teacher.goto("/laerer");
    await teacher.getByRole("link", { name: "Planlæg", exact: true }).click();
    await expect(teacher.getByTestId("behind-row").filter({ hasText: behind })).toBeVisible();
    await teacher.getByTestId("behind-row").filter({ hasText: behind }).getByRole("link", { name: "Planlæg" }).click();
    await expect(teacher.getByTestId("plan-missing")).toContainText(behind);
    await teacher.close();
  } finally {
    await admin.from("lesson_signoffs").delete().in("id", (rows ?? []).map((r) => r.id));
  }
});
