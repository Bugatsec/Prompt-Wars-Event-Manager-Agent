# Cleaned Prompts

## 1. Create a Basic Tool
Create a basic tool according to the statement, and make sure it works.

## 2. Dark and Light Mode
Add a dark and light mode. Dark mode should be the "Amolade" dark, and it should have an animation when toggled on and off.

## 3. Agent Questions
The agent is allowed to ask basic questions from the user if not provided in the prompt itself, such as venue capacity, event time (night or day), and other important details you think are needed.

## 4. Export Options
Add export options. The export should support MD, PDF, DOC, or HTML.

## 5. Multi-Page Flow
Currently everything is on one page. Make it multiple pages: ask one question, then animate the slide-out of that question and the slide-in of the next question. Continue like this, and add an option to go back to a previous question and then next again.

## 6. Fix the Continue Button
Fix the "Continue" button issue. It asks questions, but at the very last question the "Continue" button stopped working. Check what the issue is.

## 7. Debug Path
Add a `/debug` path where I can submit test data and see all commands that ran and whether any errors were hit.

## 8. Remove the Team Section
Remove the Team section and display the event details as the user fills them in, like on the very last page you do the same, but in the place where the Team section currently is. Make sure that section fills in as the user adds more data.

## 9. Feature Suggestions and UI Improvements
Add any feature you think I should add, maybe improve the UI. The green currently does not look that bright; make it a bright green. But before that, tell me which features in this would look good:

- **Budget donut chart:** a small animated chart next to the budget breakdown, with a "₹ unallocated" ring. Right now it's a plain list.
- **Visual timeline:** show the schedule as a vertical timeline with time dots instead of text rows. It would also show overlaps at a glance.
- **Progress on the checklist:** a "6/14 done" bar, with the checkbox state saved in localStorage so it survives a refresh.
- **Agent activity feed:** replace the plain spinner with three cards (Mastermind, Workhorse, Devil's Advocate) that light up in turn. Since you removed the Team panel, this keeps the "three agents" idea visible while the plan builds.
- **Budget presets and sliders:** quick-pick chips for the event type (Birthday, College fest, Workshop, Wedding) and a budget slider with ₹ formatting.
- **Edit and regenerate:** a "Tweak and rebuild" button on the results page, so changing the budget doesn't mean redoing the whole wizard.
- **Saved plans:** keep the last few plans in localStorage and show them as a history list.
- **Share link and copy buttons:** copy a section, or share a read-only plan link.

## 10. Accent Color Options
Yeah, add these and use color `#9dd42e` or add multiple options and give an option to choose which accent—like multiple colors—and I can choose which one I want.

## 11. Fix Hardcoded Questions Error
Fix this error too. These are a few questions the agent asks every time, so let's give that to the agent by ourselves and not waste tokens. Keep everything the same for the user—it should look like the site is preparing questions, but it will be just hardcoded:
- What time should the event start?
- How many hours should the event last?
- What is the seating capacity of the college auditorium?
- Any accessibility needs, such as wheelchair access or step-free entry?

After these questions end, send it to the agent. Then with all the stuff we got, send this to the agent now—you can ask what the agent is asking.

## 12. Share Button with Permissions
I want a share button. Since I am deployed on Render, this can store some data. I think in the share button say "Share", and below, set permissions: Read and Write. "Read" is the permission to view what the agent created, like the checklist and everything else, and "Write" is can edit. Brief the URL can look like `/share/uuid`, and add an option to make it public—which is only read, no write, and anyone with the URL can export and view with the URL. And if I want to send it to somebody with write permission, a different URL for that. I hope you understand.

## 13. UI Polishing and Pagination Fix
There is some UI polishing and pagination needed to be fixed. When I click "Build My Plan", open a new page. Then there, show the orchestration—like whatever happens after clicking "Submit Plan"—on a new page, because if that happens on the same page it becomes messier. And when everything is built, show properly what the plan is. Remove the model thing on the top right and show the share button and arrow toward the top right like usual. And show the export button in accent color—show just the export button, and when clicked, then below it show options for how you can export, like all options. Same with share. These buttons I told will be on the header, and the copy and edit brief buttons on the plan itself. Use full page. Add an "Ask Question" button—click, ask a question or add things up, and the plan gets updated accordingly.

## 14. Fix Share Button
You broke the share button. It doesn't share—it says "share api not defined", and read access/write access ones also don't work.

## 15. Sidebar Navigation
On the top of "Your Plan", even when the plan is ready, there are toggles like Overview, Schedule, and Budget. Move them to the left side like a file structure like GitHub. Clicking redirects to that part.

## 16. Agent Profile Images
Add images for the agents like Mastermind and all these. Find random images from Google and include those images in the agent profile picture, because currently it only shows the first letter of their name.