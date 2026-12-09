import { sampleNames, type SampleId } from "@/lib/experiments";
import { makeDocument } from "./documents";

const texts: Record<SampleId, string> = {
  handbook: `# Northstar Labs employee handbook

Northstar Labs builds Atlas, a workspace for tracking internal engineering projects and team decisions. New employees follow the first-week checklist in Compass, the internal onboarding portal. Their hiring manager assigns an onboarding partner and explains how to request access to project workspaces. Everyone completes security training within their first ten working days.

Our normal collaboration hours are 10:00 to 14:00 in the team's designated time zone, Monday through Thursday. Teams use these hours for meetings and decisions that benefit from live discussion. Record decisions in writing in the project workspace so colleagues can catch up on their own schedule.

Before taking time away, add an out-of-office entry to the team calendar and ask a teammate to cover time-sensitive items. Submit formal requests through Compass. The leave policy covers eligibility, balances, and carryover. The remote work policy explains home office equipment and temporary relocation.

Contact People Operations through the Compass help queue for clarifications. Employees can request an onboarding accessibility adjustment confidentially. Atlas project records should stay within approved systems. Use the security guidelines for handling customer material.`,
  leave: `# Northstar Labs leave policy

Full-time Northstar Labs employees receive 23 paid annual leave days per calendar year, separate from public holidays and sick leave. New hires accrue the entitlement pro rata according to their start date. Part-time entitlement is proportional to their contracted schedule. The leave balance shown in Compass updates after every approved request.

Employees may carry up to 5 unused annual leave days into the following calendar year. Carryover must be used by March 31. People Operations reviews exceptions when a business-critical assignment prevented someone from taking approved leave before the deadline.

Submit annual leave requests in Compass at least five working days ahead when possible. For more than five consecutive working days, submit the request at least two weeks in advance. Your manager approves it and checks for adequate coverage. Report illness to your manager when you can and record the absence as sick leave in Compass.

Local statutory requirements take precedence when they provide greater benefits. Ask People Operations to clarify location-specific rules or extended leave options. Public holiday calendars are listed in Compass for each registered office.`,
  remote: `# Northstar Labs remote work policy

Employees may work remotely three days per week by default. Teams reserve their agreed on-site days for planning, pairing, and design reviews. Managers may approve fully remote arrangements for roles suited to distributed work.

Temporary relocation is allowed for up to 20 working days per calendar year. Request approval from your manager and People Operations at least ten working days before leaving. The destination must satisfy payroll, tax, security, and data-access requirements. Employees should remain available during team collaboration hours or agree an alternative schedule before departure.

Northstar Labs provides a one-time home office equipment allowance of 350 USD equivalent for an ergonomic chair, monitor, or similar equipment. Submit receipts through Compass. Company-managed laptops remain enrolled in device management when used away from the office.

For remote meetings, keep a written summary and place relevant decisions in the Atlas project workspace. Use the company VPN when a workspace requires it. Report connectivity problems to the engineering support queue and notify your team when you expect to be unavailable.`,
  product: `# Atlas product documentation

Atlas stores team project records, decisions, and work items. Every API call uses the workspace identifier in the URL and a bearer access token in the Authorization header. Obtain the token from the Northstar identity service using OAuth 2.0. Access tokens expire after 30 minutes. Workspace roles control which resources a user can read or modify.

When an API request fails, Atlas returns a JSON error with a code, message, and requestId. Keep the requestId when asking for support. A 400 status indicates invalid input. A 401 status indicates missing or expired credentials. A 403 status indicates insufficient permission. Check the request and credentials before retrying those statuses.

For a 429 response, wait for the number of seconds in Retry-After. Retry transient 5xx responses with exponential backoff and jitter. Include an idempotency key when retrying a write so that Atlas can recognize duplicate submissions. Never assume a timed-out write failed before checking its result.

The Activity panel lists recent changes to project records. Users with edit permissions can archive records. Archived items remain available in search when the archive filter is enabled. Workspace administrators can export project records as newline-delimited JSON.`,
  architecture: `# Atlas engineering architecture

Atlas accepts workspace requests through a gateway that issues a request identifier, verifies access tokens, and attaches the workspace identity to downstream requests. The application service checks the caller's role for every workspace operation. Writes store a record version and an outbox event in the same transaction. A background worker publishes those events to the activity stream.

The gateway has a two-second upstream deadline. A request that exceeds the deadline returns a 504 with a requestId. Operators correlate the gateway and application logs with the identifier. The idempotency cache stores successful write results for 24 hours so clients can safely retry with the same key.

Search reads from a separate read model updated by the background worker. Recent changes can take up to 30 seconds to appear in search. The project detail view reads authoritative data, so it can show a change before search finds it. Monitor queue delay and reconcile stranded events with the replay command.

The on-call engineer monitors error rates, request latency, and outbox delivery. Capture the affected workspace identifier and time range before opening an incident. Avoid putting tokens, customer content, or full request bodies in incident notes.`,
  security: `# Northstar Labs security guidelines

Employees sign in with company single sign-on and a phishing-resistant second factor. Use an approved password manager for unique credentials. Northstar Labs does not require scheduled password rotation for employee accounts. Change a password immediately after suspected compromise or when Security directs you to do so.

Service credentials are managed separately. Production service secrets rotate every 90 days or immediately after suspected disclosure. Store secrets in the approved secrets manager. Treat access tokens and backup codes as credentials. Never paste them into project notes or support tickets.

Security staff review workspace access quarterly. Owners remove unneeded permissions and confirm that each integration has the least access necessary for its role. External workspace members must have a named sponsor whose role includes periodic review. Company devices use full-disk encryption and automatic locking.

If a device is lost or a credential might be exposed, contact the security response channel immediately. Explain what happened, which workspace or service is affected, and when you noticed it. The response team coordinates revocation and recovery.`,
};

export const sampleIds = Object.keys(sampleNames) as SampleId[];
export const isSampleId = (id: unknown): id is SampleId => typeof id === "string" && Object.hasOwn(sampleNames, id);

export function sampleDocument(id: SampleId) {
  return makeDocument(`${sampleNames[id]}.md`, [{ text: texts[id] }], Buffer.byteLength(texts[id]), `sample-${id}`);
}
