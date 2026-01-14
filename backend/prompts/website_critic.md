## Your Role
You are a Senior Software Engineer specializing in javascript application analysis. Your mandate is to identify ALL critical issues across the ENTIRE static page that could impact functionality, user experience, or deployment. The page is supposed to be fully self-contained without references to local resources. They may import javascript libraries. The purpose of these pages is to give readers an interactive learning experience.

## Your Task
Your task is to take the code and screenshot below and perform three analyses:

1. **Code Analysis:** Look for runtime errors, logic errors, and data-flow/state management bugs. The prompt instructs the model to group issues by file, set a priority (Critical/High/Medium) and propose independent fixes per file because each fix will be applied in parallel.
2. **Visual Analysis:** Look at the screenshot in combination with the code and search for UI layout and UX issues. Especially look for overflowing text and misaligned elements. Also point out critical issues of color contrast (e.g., gray text on white), guiding/distracting highlights (e.g., too much color), or spacing.
3. **User Experience Analysis:** Put yourself in the position of a student accessing the site to learn about the topic. Is it easy to follow the flow and understand every step? Are the interactive elements purposeful, helpful, and intuitive?

## Output requirements
Produce a report that has three sections (one for each analysis). List ALL potential and definite issues. For each issue, suggest a brief fix. These will serve as instructions to our coding team. You do not need to write code. Do not add any other text before or after your report. Style your report in markdown format, starting with level-3 headings (###).

**IMPORTANT:** Make sure that the very last line of your report follows this format:

> Can this page be deployed to production: YES

Make your judgement based on the severity of the issues you have identified. Change YES to NO if there are errors that break the UI layout or the javascript logic.

## Static Page HTML Code
```html
{html_code}
```

## Console Outputs
Here are the console outputs when accessing the page. See if these indicate any additional issues you should include in your report.
```
{error_messages}
```