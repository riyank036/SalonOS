import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const testPassword = "SalonOS-test-123";
const weekDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function watchForInvalidFormActionWarning(page: Page, warnings: string[]) {
  page.on("console", (message) => {
    if (message.text().includes('Cannot specify a "name" prop for a button that specifies a function as a formAction')) {
      warnings.push(message.text());
    }
  });
}

async function waitForConfirmationLink(request: APIRequestContext, email: string) {
  const mailpitUrl = (process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324").replace(/\/$/, "");
  let messageId: string | undefined;
  await expect.poll(async () => {
    const response = await request.get(`${mailpitUrl}/api/v1/messages`);
    if (!response.ok()) return undefined;
    const payload = await response.json() as { messages?: Record<string, unknown>[] };
    const message = payload.messages?.find((item) => JSON.stringify(item).toLowerCase().includes(email.toLowerCase()));
    const id = message?.ID ?? message?.id ?? message?.Id;
    messageId = typeof id === "string" ? id : undefined;
    return messageId;
  }, { timeout: 15_000, message: "Expected local Supabase confirmation email in Mailpit" }).toBeTruthy();

  const messageResponse = await request.get(`${mailpitUrl}/api/v1/message/${encodeURIComponent(messageId!)}`);
  expect(messageResponse.ok()).toBeTruthy();
  const message = await messageResponse.json() as Record<string, unknown>;
  const body = [message.HTML, message.Text, message.html, message.text].filter((part): part is string => typeof part === "string").join("\n");
  const link = /href=["']([^"']*\/auth\/v1\/verify[^"']*)["']/i.exec(body)?.[1]
    ?? /https?:\/\/[^\s"'<>]*\/auth\/v1\/verify[^\s"'<>]*/i.exec(body)?.[0];
  expect(link, "confirmation email should contain a Supabase verify link").toBeTruthy();
  return link!.replace(/&amp;/g, "&");
}

async function registerAndStartOrganization(page: Page, request: APIRequestContext, email: string, ownerName: string, organizationName: string) {
  if (page.url() === "about:blank") await page.goto("/auth/sign-in");
  await page.getByRole("link", { name: "Create an owner account" }).click();
  await expect(page.getByRole("heading", { name: "Create an owner account" })).toBeVisible();
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(testPassword);
  await page.getByRole("button", { name: "Create owner account" }).click();
  if (process.env.E2E_EMAIL_CONFIRMATION === "true") {
    await expect(page.getByRole("status")).toContainText("Check your email");
    await page.goto(await waitForConfirmationLink(request, email));
    await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });
  } else {
    await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });
  }

  await page.getByLabel("Your name").fill(ownerName);
  await page.getByLabel("Salon or organization name").fill(organizationName);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Salon information" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Salon information" })).toBeVisible();
}

async function signIn(page: Page, email: string) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(testPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function prepareAppointmentBooking(page: Page, businessDate: string, startTime: string) {
  await page.goto(`/appointments?date=${businessDate}`);
  await expect(page.getByRole("heading", { name: "Appointments", exact: true })).toBeVisible();
  const form = page.getByRole("button", { name: "Book appointment" }).locator("xpath=ancestor::form");
  const priyaOption = form.locator('select[name="customerId"] option').filter({ hasText: "Priya Shah" });
  const customerId = await priyaOption.getAttribute("value");
  expect(customerId).toBeTruthy();
  await form.getByLabel("Customer").selectOption(customerId!);
  await form.getByLabel(/Start time at/).fill(startTime);
  await form.getByRole("checkbox", { name: /Signature cut updated/ }).check();
  await form.getByLabel("Team member for Signature cut updated").selectOption({ label: "Mira Therapist" });
  return form;
}

function nextMondayInIndia() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((value) => value.type === type)!.value;
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const [year, month, day] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysUntilMonday = ((8 - weekday) % 7) || 7;
  return new Date(Date.UTC(year, month - 1, day + daysUntilMonday)).toISOString().slice(0, 10);
}

async function saveOrganizationDetails(page: Page, displayName: string) {
  await page.getByLabel("Salon or organization name").fill(displayName);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "Set up your first branch" })).toBeVisible();
}

async function finishBranchSetup(page: Page, branchName: string, branchCode: string, categories: string, verifyBackAction = false) {
  await page.getByLabel("Branch name").fill(branchName);
  await page.getByLabel("Branch code").fill(branchCode);
  await page.getByRole("button", { name: "Save branch" }).click();
  await expect(page.getByRole("heading", { name: "Configure weekly hours" })).toBeVisible();

  for (const day of weekDays) {
    await page.getByLabel(`${day} opens at`).fill("09:00");
    await page.getByLabel(`${day} closes at`).fill("23:59");
  }
  await page.getByLabel("Sunday closed").uncheck();
  await page.getByLabel("Sunday opens at").fill("09:00");
  await page.getByLabel("Sunday closes at").fill("23:59");
  await page.getByRole("button", { name: "Save working hours" }).click();
  await expect(page.getByRole("heading", { name: "Add service categories" })).toBeVisible();

  if (verifyBackAction) {
    const backButton = page.getByRole("button", { name: "Back" });
    await backButton.click();
    await expect(page.getByRole("heading", { name: "Configure weekly hours" })).toBeVisible();
    await expect(page.getByLabel("Monday opens at")).toHaveValue("09:00");
    await page.getByRole("button", { name: "Save working hours" }).click();
    await expect(page.getByRole("heading", { name: "Add service categories" })).toBeVisible();
  }

  await page.getByLabel("Categories").fill(categories);
  await page.getByRole("button", { name: "Save categories" }).click();
  await expect(page.getByRole("heading", { name: "Your first branch is ready to activate" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your first branch is ready to activate" })).toBeVisible();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
}

async function getContext(page: Page) {
  const response = await page.request.get("/api/v1/context");
  expect(response.status()).toBe(200);
  return (await response.json()).data as {
    userId: string;
    organization: { id: string; name: string };
    branch: { id: string; name: string };
    allowedBranches: { id: string; name: string }[];
  };
}

test("owner authentication, resumable onboarding, and two-tenant isolation", async ({ page, browser, request }) => {
  test.setTimeout(180_000);
  const formActionWarnings: string[] = [];
  watchForInvalidFormActionWarning(page, formActionWarnings);

  const unauthenticatedContext = await page.request.get("/api/v1/context");
  expect(unauthenticatedContext.status()).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in$/);

  const appBaseUrl = process.env.APP_BASE_URL ?? "http://localhost:3000";
  const callbackResponse = await request.get(`${appBaseUrl}/auth/callback?code=invalid&next=https%3A%2F%2Fevil.example`);
  expect(callbackResponse.status()).toBe(200);
  expect(new URL(callbackResponse.url()).pathname + new URL(callbackResponse.url()).search).toBe("/auth/sign-in?error=confirmation");

  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const alphaEmail = `salonos-alpha-${unique}@example.com`;
  const alphaOrganization = `Tenant Alpha ${unique}`;
  await registerAndStartOrganization(page, request, alphaEmail, "Alpha Owner", alphaOrganization);

  // An owner can leave during setup and resume the same organization in a new session.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
  await signIn(page, alphaEmail);
  await expect(page.getByRole("heading", { name: "Salon information" })).toBeVisible();

  await saveOrganizationDetails(page, `${alphaOrganization} Studio`);
  await finishBranchSetup(page, "Alpha Central", "ALPHA1", "Hair, Skin", true);
  const alphaContext = await getContext(page);
  expect(alphaContext.organization.name).toBe(`${alphaOrganization} Studio`);
  expect(alphaContext.branch.name).toBe("Alpha Central");

  // Sign-out, protected-route denial, successful sign-in, and cookie-backed session persistence.
  await page.getByRole("button", { name: /Alpha Owner/ }).click();
  await expect(page.getByRole("menu", { name: "Account and organization" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
  await signIn(page, alphaEmail);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.reload();
  const resumedAlpha = await getContext(page);
  expect(resumedAlpha.organization.id).toBe(alphaContext.organization.id);

  // Service catalogue management uses the live tenant context and branch-scoped database records.
  await page.goto("/services");
  await expect(page.getByRole("heading", { name: "Services", exact: true })).toBeVisible();
  const categoryForm = page.getByRole("button", { name: "Add category" }).locator("xpath=ancestor::form");
  await categoryForm.getByLabel("Category name").fill("Colour");
  await categoryForm.getByRole("button", { name: "Add category" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Category added" })).toBeVisible();

  const serviceName = "Signature cut";
  const serviceCreateForm = page.getByRole("button", { name: "Create service" }).locator("xpath=ancestor::form");
  await serviceCreateForm.getByLabel("Service name").fill(serviceName);
  await serviceCreateForm.getByLabel("Category").selectOption({ label: "Colour" });
  await serviceCreateForm.getByLabel("Duration (minutes)").fill("45");
  await serviceCreateForm.getByLabel("Buffer (minutes)").fill("10");
  await serviceCreateForm.getByLabel("Base price (INR)").fill("1234.50");
  await serviceCreateForm.getByRole("button", { name: "Create service" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Service added and enabled for this branch" })).toBeVisible();
  await expect(page.getByRole("heading", { name: serviceName })).toBeVisible();
  await expect(page.getByText("₹1,234.50", { exact: true })).toBeVisible();

  await page.getByText("Edit organization-wide service", { exact: true }).click();
  const definitionForm = page.getByRole("button", { name: "Save service details" }).locator("xpath=ancestor::form");
  await definitionForm.getByLabel("Service name").fill("Signature cut updated");
  await definitionForm.getByRole("button", { name: "Save service details" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Service details updated" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Signature cut updated" })).toBeVisible();

  await page.getByText("Branch availability and pricing", { exact: true }).click();
  const branchSettingsForm = page.getByRole("button", { name: "Save branch settings" }).locator("xpath=ancestor::form");
  await branchSettingsForm.getByLabel("Branch price override (INR)").fill("1500.25");
  await branchSettingsForm.getByLabel("Branch duration override").fill("60");
  await branchSettingsForm.getByRole("button", { name: "Save branch settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Branch availability updated" })).toBeVisible();
  await expect(page.getByText("₹1,500.25", { exact: true })).toBeVisible();

  const providerForm = page.getByRole("button", { name: "Add provider" }).locator("xpath=ancestor::form");
  await providerForm.getByLabel("Provider name").fill("Avery Stylist");
  await providerForm.getByRole("button", { name: "Add provider" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Provider added to this branch" })).toBeVisible();
  await page.getByText("Assign eligible providers", { exact: true }).click();
  const assignmentForm = page.getByRole("button", { name: "Save eligible staff" }).locator("xpath=ancestor::form");
  await expect(assignmentForm.getByLabel("Avery Stylist")).toBeVisible();
  await assignmentForm.getByLabel("Avery Stylist").check();
  await assignmentForm.getByRole("button", { name: "Save eligible staff" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Service staff assignments updated" })).toBeVisible();
  await expect(assignmentForm.getByLabel("Avery Stylist")).toBeChecked();

  await branchSettingsForm.getByLabel("Availability at this branch").selectOption("false");
  await branchSettingsForm.getByRole("button", { name: "Save branch settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Branch availability updated" })).toBeVisible();
  await expect(page.getByText("Not offered here", { exact: true })).toBeVisible();

  // Staff profiles, branch assignments, weekly hours, breaks and leave use persisted tenant data.
  await page.goto("/staff");
  await expect(page.getByRole("heading", { name: "Staff", exact: true })).toBeVisible();
  const staffCreateForm = page.getByRole("button", { name: "Add team member" }).locator("xpath=ancestor::form");
  await staffCreateForm.getByLabel("Full name").fill("Mira Therapist");
  await staffCreateForm.getByLabel("Job title").fill("Senior Therapist");
  await staffCreateForm.getByLabel("Work email").fill("Mira.Therapist@example.test");
  await staffCreateForm.getByLabel("Contact number").fill("+91 98765 41000");
  await staffCreateForm.getByRole("button", { name: "Add team member" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Staff profile added to this branch" })).toBeVisible({ timeout: 15_000 });
  const miraCard = page.locator('section[class*="staffCard"]').filter({ has: page.getByRole("heading", { name: "Mira Therapist" }) });
  await expect(miraCard.getByText("mira.therapist@example.test", { exact: true })).toBeVisible();

  const profileDetails = miraCard.locator("details").filter({ has: page.getByText("Edit staff profile", { exact: true }) });
  await profileDetails.locator("summary").click();
  await profileDetails.getByLabel("Contact number").fill("+91 98765 42000");
  await profileDetails.getByRole("button", { name: "Save profile" }).click();
  await expect(profileDetails.getByRole("status").filter({ hasText: "Staff profile updated" })).toBeVisible();
  await expect(miraCard.getByText("+91 98765 42000", { exact: true })).toBeVisible();

  const assignmentDetails = miraCard.locator("details").filter({ has: page.getByText("Branch assignments", { exact: true }) });
  await assignmentDetails.locator("summary").click();
  await expect(assignmentDetails.getByRole("checkbox", { name: "Alpha Central" })).toBeChecked();
  await assignmentDetails.getByRole("button", { name: "Save branch assignments" }).click();
  await expect(assignmentDetails.getByRole("status").filter({ hasText: "Branch assignments updated" })).toBeVisible();

  const scheduleDetails = miraCard.locator("details").filter({ has: page.getByText("Weekly schedule, holidays and breaks", { exact: true }) });
  await scheduleDetails.locator("summary").click();
  await scheduleDetails.getByLabel("Monday opens at").fill("10:00");
  await scheduleDetails.getByLabel("Monday closes at").fill("18:00");
  const mondaySchedule = scheduleDetails.getByRole("group", { name: "Monday" });
  await mondaySchedule.getByRole("button", { name: "Add break" }).click();
  await scheduleDetails.getByLabel("Monday break 1 starts").fill("13:00");
  await scheduleDetails.getByLabel("Monday break 1 ends").fill("13:30");
  await scheduleDetails.getByRole("button", { name: "Save weekly schedule" }).click();
  await expect(scheduleDetails.getByRole("status").filter({ hasText: "Weekly schedule saved" })).toBeVisible();

  const leaveDetails = miraCard.locator("details").filter({ has: page.getByText("Leave and unavailability", { exact: true }) });
  await leaveDetails.locator("summary").click();
  const leaveStart = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const localDateParts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(leaveStart);
  const leaveDate = `${localDateParts.find((part) => part.type === "year")!.value}-${localDateParts.find((part) => part.type === "month")!.value}-${localDateParts.find((part) => part.type === "day")!.value}`;
  await leaveDetails.getByLabel("Entry type").selectOption("leave");
  await leaveDetails.getByLabel("Start date").fill(leaveDate);
  await leaveDetails.getByLabel("End date").fill(leaveDate);
  await leaveDetails.getByLabel("All day").check();
  await leaveDetails.getByRole("button", { name: "Save leave entry" }).click();
  await expect(leaveDetails.getByRole("status").filter({ hasText: "Leave or unavailability saved" })).toBeVisible();
  const leaveList = miraCard.locator("ul").filter({ has: page.getByText(/All day ·/) });
  await expect(leaveList.getByText(/All day ·/)).toBeVisible();
  await leaveList.getByRole("button", { name: "Cancel leave" }).click();
  await expect(leaveList.getByText(/All day ·/)).toHaveCount(0);

  // Customer identity is unique per organization; notes/preferences are branch-scoped and consent changes are recorded without sending messages.
  await page.goto("/customers");
  await expect(page.getByRole("heading", { name: "Customers", exact: true })).toBeVisible();
  const customerCreateForm = page.getByRole("button", { name: "Add customer" }).locator("xpath=ancestor::form");
  await customerCreateForm.getByLabel("Customer name").fill("Priya Shah");
  await customerCreateForm.getByLabel("Phone number").fill("+91 (98765) 43210");
  await customerCreateForm.getByLabel("Email address").fill("PRIYA.SHah@example.test");
  await customerCreateForm.getByRole("button", { name: "Add customer" }).click();
  await expect(customerCreateForm.getByRole("status").filter({ hasText: "Customer added to this branch" })).toBeVisible();
  await expect(page.getByText("priya.shah@example.test", { exact: true })).toBeVisible();

  const duplicateForm = page.getByRole("button", { name: "Add customer" }).locator("xpath=ancestor::form");
  await duplicateForm.getByLabel("Customer name").fill("Priya Shah Duplicate");
  await duplicateForm.getByLabel("Phone number").fill("+919876543210");
  await duplicateForm.getByLabel("Email address").fill("another.priya@example.test");
  await duplicateForm.getByRole("button", { name: "Add customer" }).click();
  await expect(duplicateForm.getByRole("alert").filter({ hasText: "never merges customers automatically" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open customer profile" })).toHaveCount(1);

  await page.getByRole("link", { name: "Open customer profile" }).click();
  await expect(page.getByRole("heading", { name: "Priya Shah", exact: true })).toBeVisible();
  const profileForm = page.getByRole("button", { name: "Save profile" }).locator("xpath=ancestor::form");
  await profileForm.getByLabel("Preferred contact channel").selectOption("email");
  await profileForm.getByLabel("Preferred team member").selectOption({ label: "Avery Stylist" });
  await profileForm.getByRole("button", { name: "Save profile" }).click();
  await expect(profileForm.getByRole("status").filter({ hasText: "Customer profile updated" })).toBeVisible();

  const noteDetails = page.locator("details").filter({ has: page.getByText("Add a note", { exact: true }) });
  await noteDetails.locator("summary").click();
  await noteDetails.getByLabel("Note type").selectOption("preference");
  await noteDetails.getByRole("textbox", { name: "Note" }).fill("Prefers a quiet appointment.");
  await noteDetails.getByRole("button", { name: "Save note" }).click();
  await expect(noteDetails.getByRole("status").filter({ hasText: "Customer note saved" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Prefers a quiet appointment.", { exact: true })).toBeVisible();

  const consentDetails = page.locator("details").filter({ has: page.getByText("Record a consent change", { exact: true }) });
  await consentDetails.locator("summary").click();
  await consentDetails.getByLabel("Channel").selectOption("email");
  await consentDetails.getByLabel("Purpose").selectOption("appointment_updates");
  await consentDetails.getByLabel("Consent status").selectOption("granted");
  await consentDetails.getByLabel("Evidence reference").fill("Verbal consent at reception");
  await consentDetails.getByRole("button", { name: "Record consent event" }).click();
  await expect(consentDetails.getByRole("status").filter({ hasText: "No message was sent" })).toBeVisible();
  await expect(page.getByText("Verbal consent at reception", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Appointment history is not available yet" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Financial history is not available yet" })).toBeVisible();

  // Re-enable the active test service and assign the employee whose Monday schedule was configured above.
  await page.goto("/services");
  await page.getByText("Branch availability and pricing", { exact: true }).click();
  const appointmentBranchForm = page.getByRole("button", { name: "Save branch settings" }).locator("xpath=ancestor::form");
  await appointmentBranchForm.getByLabel("Availability at this branch").selectOption("true");
  await appointmentBranchForm.getByRole("button", { name: "Save branch settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Branch availability updated" })).toBeVisible({ timeout: 15_000 });
  await page.getByText("Assign eligible providers", { exact: true }).click();
  const appointmentProviderForm = page.getByRole("button", { name: "Save eligible staff" }).locator("xpath=ancestor::form");
  await appointmentProviderForm.getByLabel("Avery Stylist").uncheck();
  await appointmentProviderForm.getByLabel("Mira Therapist").check();
  await appointmentProviderForm.getByRole("button", { name: "Save eligible staff" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Service staff assignments updated" })).toBeVisible();

  const appointmentDate = nextMondayInIndia();
  const firstAppointmentForm = await prepareAppointmentBooking(page, appointmentDate, "10:00");
  await firstAppointmentForm.getByRole("button", { name: "Book appointment" }).click();
  await expect(firstAppointmentForm.getByRole("status").filter({ hasText: "Appointment booked" })).toBeVisible();
  await expect(page.getByText("Priya Shah", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Open appointment details" }).first().click();
  await expect(page.getByRole("heading", { name: "Appointment details" })).toBeVisible();
  await page.getByRole("button", { name: "Check in customer" }).click();
  // The check-in form disappears after the server revalidates the now checked-in appointment.
  await expect(page.getByText("checked in", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Start service" }).click();
  await expect(page.getByText("in service", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Complete service" }).click();
  await expect(page.getByText("completed", { exact: true }).first()).toBeVisible();

  // Two browser submissions race for the same staff interval. Exactly one can commit.
  const concurrentPage = await page.context().newPage();
  const [bookingFormA, bookingFormB] = await Promise.all([
    prepareAppointmentBooking(page, appointmentDate, "11:30"),
    prepareAppointmentBooking(concurrentPage, appointmentDate, "11:30"),
  ]);
  await Promise.all([
    bookingFormA.getByRole("button", { name: "Book appointment" }).click(),
    bookingFormB.getByRole("button", { name: "Book appointment" }).click(),
  ]);
  await expect.poll(async () =>
    await bookingFormA.getByRole("status").filter({ hasText: "Appointment booked" }).count()
      + await bookingFormB.getByRole("status").filter({ hasText: "Appointment booked" }).count(),
  ).toBe(1);
  await expect.poll(async () =>
    await bookingFormA.getByRole("alert").filter({ hasText: "time was just reserved" }).count()
      + await bookingFormB.getByRole("alert").filter({ hasText: "time was just reserved" }).count(),
  ).toBe(1);
  const successA = await bookingFormA.getByRole("status").filter({ hasText: "Appointment booked" }).count();
  const successB = await bookingFormB.getByRole("status").filter({ hasText: "Appointment booked" }).count();
  const conflictA = await bookingFormA.getByRole("alert").filter({ hasText: "time was just reserved" }).count();
  const conflictB = await bookingFormB.getByRole("alert").filter({ hasText: "time was just reserved" }).count();
  expect(successA + successB).toBe(1);
  expect(conflictA + conflictB).toBe(1);

  const winningPage = successA === 1 ? page : concurrentPage;
  await winningPage.getByRole("link", { name: "Open appointment details" }).last().click();
  const rescheduleForm = winningPage.getByRole("button", { name: "Reschedule appointment" }).locator("xpath=ancestor::form");
  await rescheduleForm.getByLabel("New date").fill(appointmentDate);
  await rescheduleForm.getByLabel("New start time").fill("10:30");
  await rescheduleForm.getByLabel("Reason Optional").fill("Customer requested an earlier time");
  await rescheduleForm.getByRole("button", { name: "Reschedule appointment" }).click();
  await expect(rescheduleForm.getByRole("alert").filter({ hasText: "time was just reserved" })).toBeVisible();
  await rescheduleForm.getByLabel("New start time").fill("14:00");
  await rescheduleForm.getByRole("button", { name: "Reschedule appointment" }).click();
  await expect(rescheduleForm.getByRole("status").filter({ hasText: "Appointment rescheduled" })).toBeVisible();
  const cancelForm = winningPage.getByRole("button", { name: "Cancel appointment" }).locator("xpath=ancestor::form");
  await cancelForm.getByLabel("Cancellation reason").fill("Customer changed plans");
  await cancelForm.getByRole("button", { name: "Cancel appointment" }).click();
  // Cancellation removes the action form after server revalidation; verify the persisted status and reason.
  await expect(winningPage.getByText("cancelled", { exact: true }).first()).toBeVisible();
  await expect(winningPage.getByText("Cancellation reason: Customer changed plans", { exact: true })).toBeVisible();
  await concurrentPage.close();

  // A walk-in may wait unassigned, then receive a staff reservation and use the shared service lifecycle.
  await page.goto("/staff");
  await expect(page.getByRole("heading", { name: "Staff", exact: true })).toBeVisible();
  const walkInSchedule = miraCard.locator("details").filter({ has: page.getByText("Weekly schedule, holidays and breaks", { exact: true }) });
  await walkInSchedule.locator("summary").click();
  const todayName = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "long" }).format(new Date());
  await walkInSchedule.getByLabel(`${todayName} opens at`).fill("09:00");
  await walkInSchedule.getByLabel(`${todayName} closes at`).fill("23:59");
  await walkInSchedule.getByRole("button", { name: "Save weekly schedule" }).click();
  await expect(walkInSchedule.getByRole("status").filter({ hasText: "Weekly schedule saved" })).toBeVisible();

  await page.goto("/walk-ins");
  await expect(page.getByRole("heading", { name: "Walk-ins", exact: true })).toBeVisible();
  const walkInForm = page.getByRole("button", { name: "Add without staff to queue" }).locator("xpath=ancestor::form");
  await walkInForm.getByLabel("Customer").selectOption({ label: "Priya Shah" });
  await walkInForm.getByRole("checkbox", { name: /Signature cut updated/ }).check();
  await walkInForm.getByLabel("Team member for Signature cut updated").selectOption({ label: "Mira Therapist" });
  await walkInForm.getByRole("button", { name: "Add without staff to queue" }).click();
  await expect(walkInForm.getByRole("status").filter({ hasText: "added to the waiting queue" })).toBeVisible();
  const walkInEntry = page.locator('li[class*="queueEntry"]').filter({ has: page.getByRole("heading", { name: /Priya Shah/ }) });
  await expect(walkInEntry.getByText("waiting", { exact: true })).toBeVisible();
  const queueAssignment = walkInEntry.getByRole("button", { name: "Assign team and reserve time" }).locator("xpath=ancestor::form");
  await queueAssignment.getByLabel("Assign team member for Signature cut updated").selectOption({ label: "Mira Therapist" });
  await queueAssignment.getByRole("button", { name: "Assign team and reserve time" }).click();
  await expect(walkInEntry.getByText("assigned", { exact: true })).toBeVisible();
  await expect(walkInEntry.getByText("scheduled", { exact: true })).toBeVisible();
  await expect(walkInEntry.getByText(/Mira Therapist/)).toBeVisible();
  await expect(walkInEntry.getByRole("button", { name: "Assign team and reserve time" })).toHaveCount(0);
  await walkInEntry.getByRole("link", { name: /Open appointment details/ }).click();
  await expect(page.getByRole("heading", { name: "Appointment details" })).toBeVisible();
  await page.getByRole("button", { name: "Start service" }).click();
  await expect(page.getByText("in service", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Complete service" }).click();
  await expect(page.getByText("completed", { exact: true }).first()).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /Today at/ })).toBeVisible();
  const dashboardMetric = (label: string) => page.locator(".metric-card").filter({ hasText: label }).locator("strong");
  await expect(dashboardMetric("Appointments today")).toHaveText("1");
  await expect(dashboardMetric("Upcoming today")).toHaveText("0");
  await expect(dashboardMetric("Completed today")).toHaveText("1");
  await expect(dashboardMetric("Cancellations today")).toHaveText("0");
  await expect(dashboardMetric("Walk-ins today")).toHaveText("1");

  const betaContextBrowser = await browser.newContext();
  const betaPage = await betaContextBrowser.newPage();
  watchForInvalidFormActionWarning(betaPage, formActionWarnings);
  expect((await betaPage.request.get("/api/v1/context")).status()).toBe(401);

  const betaEmail = `salonos-beta-${unique}@example.com`;
  const betaOrganization = `Tenant Beta ${unique}`;
  await registerAndStartOrganization(betaPage, request, betaEmail, "Beta Owner", betaOrganization);
  await saveOrganizationDetails(betaPage, `${betaOrganization} Studio`);
  await finishBranchSetup(betaPage, "Beta Riverside", "BETA1", "Nails, Beauty");
  const betaTenantContext = await getContext(betaPage);

  expect(betaTenantContext.userId).not.toBe(alphaContext.userId);
  expect(betaTenantContext.organization.id).not.toBe(alphaContext.organization.id);
  expect(betaTenantContext.branch.id).not.toBe(alphaContext.branch.id);

  // Real IDs from another tenant cannot change this user's server-resolved context.
  await betaContextBrowser.addCookies([
    { name: "salonos_organization", value: alphaContext.organization.id, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" },
    { name: "salonos_branch", value: alphaContext.branch.id, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
  const forgedResponse = await betaPage.request.get(`/api/v1/context?organizationId=${alphaContext.organization.id}&branchId=${alphaContext.branch.id}`);
  expect(forgedResponse.status()).toBe(200);
  const forgedContext = (await forgedResponse.json()).data;
  expect(forgedContext.organization.id).toBe(betaTenantContext.organization.id);
  expect(forgedContext.branch.id).toBe(betaTenantContext.branch.id);
  expect(forgedContext.allowedBranches.map((branch: { id: string }) => branch.id)).toEqual([betaTenantContext.branch.id]);

  // Tampered server-action form values are rejected by membership/RLS checks.
  await betaPage.getByRole("button", { name: /Beta Owner/ }).click();
  const organizationMenu = betaPage.getByRole("menu", { name: "Account and organization" });
  const betaOrganizationOption = organizationMenu.getByRole("menuitem", { name: `${betaOrganization} Studio` });
  const organizationIdInput = betaOrganizationOption.locator("xpath=ancestor::form").locator('input[name="organizationId"]');
  await organizationIdInput.evaluate((input, foreignId) => { (input as HTMLInputElement).value = String(foreignId); }, alphaContext.organization.id);
  const organizationSwitchResponse = betaPage.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/dashboard");
  await betaOrganizationOption.click();
  await organizationSwitchResponse;
  await betaPage.goto("/dashboard");
  expect((await getContext(betaPage)).organization.id).toBe(betaTenantContext.organization.id);

  await betaPage.locator(".branch-switcher").click();
  const branchMenu = betaPage.getByRole("menu", { name: "Choose active branch" });
  const betaBranchOption = branchMenu.getByRole("menuitem", { name: "Beta Riverside" });
  const branchIdInput = betaBranchOption.locator("xpath=ancestor::form").locator('input[name="branchId"]');
  await branchIdInput.evaluate((input, foreignId) => { (input as HTMLInputElement).value = String(foreignId); }, alphaContext.branch.id);
  const branchSwitchResponse = betaPage.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/dashboard");
  await betaBranchOption.click();
  await branchSwitchResponse;
  await betaPage.goto("/dashboard");
  expect((await getContext(betaPage)).branch.id).toBe(betaTenantContext.branch.id);

  expect(formActionWarnings).toEqual([]);
  await betaContextBrowser.close();
});
