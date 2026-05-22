\# Resend Worker



Cloudflare Worker for sending emails via Resend API.



\## Endpoint



POST https://resend-worker.actionszam.workers.dev/send



\## Schema



```json

{

&#x20; "from": "noreply@spacexhqvip.com",

&#x20; "to": "recipient@gmail.com",

&#x20; "subject": "Your subject here",

&#x20; "html": "<p>Your email body here</p>"

}

```



\## Optional Fields



```json

{

&#x20; "from": "noreply@spacexhqvip.com",

&#x20; "to": \["one@gmail.com", "two@gmail.com"],

&#x20; "subject": "Your subject",

&#x20; "html": "<p>Body</p>",

&#x20; "cc": "someone@gmail.com",

&#x20; "bcc": "hidden@gmail.com",

&#x20; "reply\_to": "replies@spacexhqvip.com"

}

```



\## Responses



Success:

{ "success": true, "data": { "id": "re\_xxxxxxxxx" } }



Error:

{ "error": "..." }



\## Setup



1\. npm install

2\. npx wrangler secret put RESEND\_API\_KEY

3\. npx wrangler deploy



\## Test



$body = '{"from":"noreply@spacexhqvip.com","to":"you@gmail.com","subject":"Test","html":"<p>Hello</p>"}' ; Invoke-RestMethod -Uri 'https://resend-worker.actionszam.workers.dev/send' -Method POST -ContentType 'application/json' -Body $body

