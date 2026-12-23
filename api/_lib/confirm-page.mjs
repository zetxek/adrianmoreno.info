/**
 * The page behind the emailed confirmation link. The form has no action, so it
 * posts back to the same URL and the signed query string travels with it.
 */
export function confirmPage({ failed = false } = {}) {
  const title = failed ? 'Something went wrong' : 'Confirm your subscription';
  const message = failed
    ? 'Your subscription could not be confirmed just now. Your link is still valid for 48 hours after you signed up, so please try again in a moment.'
    : 'Press the button to receive new posts from adrianmoreno.info by email.';
  const button = failed ? 'Try again' : 'Confirm subscription';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin:0; padding:15vh 24px 24px; font:18px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif; }
  main { max-width:480px; margin:0 auto; }
  h1 { font-size:28px; line-height:1.25; margin:0 0 12px; }
  p { margin:0 0 24px; }
  button { font:inherit; padding:12px 20px; border:0; border-radius:6px; background:CanvasText; color:Canvas; cursor:pointer; }
  button:focus-visible { outline:3px solid Highlight; outline-offset:3px; }
</style>
</head>
<body>
<main>
  <h1>${title}</h1>
  <p>${message}</p>
  <form method="post"><button type="submit">${button}</button></form>
</main>
</body>
</html>`;
}
