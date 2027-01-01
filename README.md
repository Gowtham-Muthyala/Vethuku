# Vethuku

![The Vethuku logo](site/brand/vethuku-icon-180.png)

*Vethuku* means "search" in Telugu.

Checks company career systems and open job feeds six times a day, keeps recent Python roles in the UK, Ireland, Germany, the Netherlands and Japan, and publishes them as a website on GitHub Pages. Each job has the company logo, full advert, location, posting date, a fit score, visa wording and an Apply button. A built-in tracker follows each application from To apply to Offer.

## Put it online (once, about 10 minutes)

1. Create a new **public** GitHub repository, for example `Vethuku`. Free GitHub accounts can only use Pages with public repositories.
2. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Open **Settings > Secrets and variables > Actions** and add two repository secrets:

   | Name | Value |
   | --- | --- |
   | `SITE_EMAIL` | The email you will sign in with |
   | `SITE_CODE` | Your security code: at least 16 characters, 8 or more of them different |

   Let your password manager create the code, or run `openssl rand -base64 18`. GitHub never shows a secret again, so save the code first.
4. Push this folder to the `main` branch:

   ```bash
   git init -b main
   git add .
   git commit -m "Add Vethuku"
   git remote add origin https://github.com/YOUR-USERNAME/Vethuku.git
   git push -u origin main
   ```

5. Open the **Actions** tab and watch "Find jobs and publish". When it finishes, sign in at `https://YOUR-USERNAME.github.io/Vethuku/`.

After that it runs by itself at 05:23, 08:23, 11:23, 14:23, 17:23 and 20:23 UTC. GitHub sometimes starts scheduled runs late. For an extra check, choose **Check now** on the site, then **Run workflow**.

## How the sign-in works

GitHub Pages can't check a password, so the job data is encrypted before it is published. The key is made from your email and code together. Your browser needs both to open it, and neither one is stored in the site.

- **How long you stay signed in:** refreshing the page keeps you signed in for up to 12 hours in that tab. A new tab asks again, unless you tick **Keep me signed in for 30 days**.
- **Why the code must be long:** anyone can download the encrypted file and try codes on their own computer, with no limit on attempts. A 6-digit code would fall quickly. Weak codes stop the run.
- **To change the email or code:** edit the secret, then run the workflow. Every device has to sign in again. Someone who kept an old copy of the file could still open that copy with the old code.
- **If you forget the code:** set a new one. Your tracker is not affected.
- **What sign-in does not hide:** the repository itself, including this guide and the list of companies it checks. Your tracker is not in it.
- **On a shared computer:** the tracker is kept in the browser without encryption. Someone with access to your computer account could find it with developer tools.

## Use it

- **Jobs**: read an advert, then **Apply now**, **Save** or **Skip**. The next advert opens by itself. Keys: `J` and `K` move, `S` saves, `X` skips, `A` opens the application page.
- **Tracker**: drag jobs between To apply, Applied, Interviewing, Offer and Rejected, or open one to set the next step, dates, contact and notes. The full advert is saved with it, so you still have it after the company takes it down. Marking a job as Applied sets a reminder for one week later.
- **Needs action**: jobs whose next step is due today or overdue.
- **My data > Choose file**: pick `App/JobHubData/data.json` to bring in your Job Hunt Hub. Choosing it again later only adds what changed.
- **My data > Backup**: the tracker lives in one browser on one device. Download a backup regularly, and use the same file to move to another device.
- **Dates on job board adverts**: a board only says when it listed an advert. The collector looks for the employer's own date in its public Personio or Greenhouse feed. If it finds none, the advert says "Listed on" and "May be older".
- **Translate to English**: appears on adverts written in another language. Chrome and Edge on a computer translate on your device. Other browsers offer Google Translate.
- **Copy advert**: copies the title, link and full text, ready to paste into Claude for a fit check and a tailored CV.

## Get an email for strong matches

Each new strong match is emailed once to `SITE_EMAIL`, by the first check that finds it. Checks with nothing new send nothing. A job counts when it was posted in the last two days, is a strong fit, doesn't rule out sponsorship and doesn't need another language.

There is one thing to set up. GitHub can't send your email by itself, so the message goes out through a Gmail account:

1. Turn on 2-Step Verification for that Gmail account, then create an app password at `myaccount.google.com/apppasswords`.
2. Under **Settings > Secrets and variables > Actions**, add it as the secret `ALERT_APP_PASSWORD`.
3. Only if the app password belongs to a different account than `SITE_EMAIL`, add that Gmail address as `ALERT_FROM`.

The next check sends an email to say that alerts have started. To pause them, open **My data > Email alerts > Pause or resume** on the site.

An app password opens the whole mailbox it belongs to, so a spare Gmail account is the safer sender. Google cancels app passwords when that account's main password changes. If an email can't be sent, the run is marked as failed after the site is published, and the next check tries again.

## Check the Workday employers from your Mac

Citi, Barclays, Morgan Stanley, Deutsche Bank, LSEG, Lloyds and 14 other entries use Workday, which turns GitHub's shared servers away. Your Mac can check them instead, slowly, at 08:10 and 18:10. It sends an encrypted file to this repository and the site updates itself. If the Mac is asleep at those times, the check runs when it wakes.

```bash
bash mac/install.sh
```

It asks for the same email and code as the site and keeps them in the Mac keychain. It works in its own copy at `~/.job-finder`, so it never touches this folder. Past checks are in `~/Library/Logs/job-finder.log`. To remove it, run `bash mac/uninstall.sh`. After changing your email or code, run the install again.

## Change what it looks for

| To change | Edit |
| --- | --- |
| Companies | `config/companies.json` |
| How many days back, or how many jobs | `config/settings.json` (180 days for company sites, 30 for job boards) |
| Career sites to check yourself | `config/by_hand.json` |
| Job titles, fit score, visa and language checks | `collector/scoring.py` |
| Countries and cities | `collector/places.py` |
| Logos (company name and website) | `config/logos.json` |
| Check times | `.github/workflows/update.yml` |

To add a company, open one of its adverts and look at the address:

| Address contains | Entry |
| --- | --- |
| `greenhouse.io/NAME/` | `{"name": "Shown name", "system": "greenhouse", "id": "NAME"}` |
| `jobs.lever.co/NAME/` | `{"name": "Shown name", "system": "lever", "id": "NAME"}` |
| `jobs.ashbyhq.com/NAME/` | `{"name": "Shown name", "system": "ashby", "id": "NAME"}` |
| `apply.workable.com/NAME/` | `{"name": "Shown name", "system": "workable", "id": "NAME"}` |
| `jobs.smartrecruiters.com/NAME/` | `{"name": "Shown name", "system": "smartrecruiters", "id": "NAME"}` |
| `HOST.myworkdayjobs.com/SITE/` | `{"name": "Shown name", "system": "workday", "host": "HOST.myworkdayjobs.com", "site": "SITE"}` |

## Optional: more job boards

Reed (UK) and Adzuna (UK, Germany, Netherlands) offer free API keys at `reed.co.uk/developers` and `developer.adzuna.com`. Add them under **Settings > Secrets and variables > Actions** as `REED_API_KEY`, `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`. Without keys, these two are skipped. Never put a key in a file here.

## Run it on your computer

Needs Python 3.10 or newer.

```bash
pip install -r requirements.txt
export SITE_EMAIL="you@example.com"
read -rs SITE_CODE && export SITE_CODE
python3 -m unittest discover -s tests
python3 -m collector
python3 -m http.server 8080 --directory site
```

Then open `http://localhost:8080`.

## Good to know

- The site and this repository are public. The job list is encrypted. The code, search rules and company list are readable. Your name, CV and applications are not in there.
- Logos come from each company's website icon and belong to those companies. A company without one shows its initials.
- LinkedIn, Indeed, Glassdoor and eFinancialCareers are not included because they don't offer an open feed for this and block automated reading.
- The visa and language labels come from the advert's wording. Always confirm with the employer.
- If a source fails, its earlier adverts stay on the site and the failure appears under **Sources**.
