# Vethuku

![The Vethuku logo](site/brand/vethuku-icon-180.png)

*Vethuku* means "search" in Telugu.

Checks company career systems and open job feeds six times a day, keeps recent Python roles in the UK, Ireland, Japan, every EU country, Switzerland and Norway, and publishes them as a website on GitHub Pages. Each job has the company logo, full advert, location, posting date, a fit score, visa wording and an Apply button. A built-in tracker follows each application from To apply to Offer.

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

After that it runs by itself at 05:23, 08:23, 11:23, 14:23, 17:23 and 20:23 UTC. GitHub often starts scheduled runs late or skips them, so it is asked every 20 minutes, and a check runs at the first chance after each planned time. Runs that aren't due stop within seconds. For an extra check, choose **Check now** on the site, then **Run workflow**.

## How the sign-in works

GitHub Pages can't check a password, so the job data is encrypted before it is published. The key is made from your email and code together. Your browser needs both to open it, and neither one is stored in the site.

- **How long you stay signed in:** refreshing the page keeps you signed in for up to 12 hours in that tab. A new tab asks again, unless you tick **Keep me signed in for 30 days**.
- **Why the code must be long:** anyone can download the encrypted file and try codes on their own computer, with no limit on attempts. A 6-digit code would fall quickly. Weak codes stop the run.
- **To change the email or code:** edit the secret, then run the workflow. Every device has to sign in again. Someone who kept an old copy of the file could still open that copy with the old code.
- **If you forget the code:** set a new one. Your tracker is not affected.
- **What sign-in does not hide:** the repository itself, including this guide and the list of companies it checks. Your tracker and resumes are not in it.
- **On a shared computer:** choose **Sign out** when you finish. What stays in that browser is encrypted and can't be read without your code. While you are signed in, someone using your computer account could open the site.

## Use it

- **Jobs**: read an advert, then **Apply now**, **Save** or **Skip**. The next advert opens by itself. Keys: `J` and `K` move, `S` saves, `X` skips, `A` opens the application page.
- **Tracker**: drag jobs between To apply, Applied, Interviewing, Offer and Rejected, or open one to set the next step, dates, contact and notes. The full advert is saved with it, so you still have it after the company takes it down. Marking a job as Applied sets a reminder for one week later.
- **Needs action**: jobs whose next step is due today or overdue.
- **Settings > Choose file**: pick `App/JobHubData/data.json` to bring in your Job Hunt Hub. Choosing it again later only adds what changed.
- **Resumes**: attach the `.tex` file you sent to each job. Only the LaTeX is stored, compressed to about 5 KB, and the same resume sent to many jobs is stored once. Pages are drawn in the browser when you open one. Keep the resumes you start from under **Base resumes**; older versions are kept.
- **Match files to jobs**: choose many `.tex` files at once. A file is attached when its name contains a job reference, or the name of a company with one tracked job.
- **Add a job**: for jobs you find elsewhere. Paste the whole advert into Job description, and the job gets the same fit score, reasons and layout as a collected one. It is marked Added manually, which a switch turns off.
- **Posted date**: the tracker shows when each job was posted and how many days later you applied. You can correct it in the job. For job boards it is the day the board listed the advert.
- **Copy and skip**: every To apply card in the tracker has icons to copy the advert or skip the job. Skipped jobs keep their notes and resume, and the Skipped filter brings them back.
- **Daily**: a quote, a game theory idea for interviews, and a technical, a behavioural and a solution design problem, new each day. Solutions can be revealed from 6 pm on your device’s clock. The three days before stay open to revisit. The content is in `site/js/daily-bank.js`.
- **Timeline**: shows how many days a job stayed in each stage, every interview round with its date and result, and which round you are waiting for. Change any date if you moved a job late.
- **Ready for a call**: opens the advert, your notes and the resume you sent side by side.
- **Settings > Backup**: one file with your tracker and resumes. Keep one now and then, in case you ever forget your code. The file isn't encrypted, so store it somewhere private.
- **Fit score**: mostly how many of the tools an advert requires are ones you have. Nice-to-haves count about a third as much. 80 or more is Strong, 60 or more is Good. It can't read between the lines, so check close calls yourself.
- **Dates on job board adverts**: a board only says when it listed an advert. The collector looks for the employer's own date in its public Personio, Greenhouse or Ashby feed. If it finds none, the advert says "Listed on" and "May be older".
- **Translate to English**: appears on adverts written in another language. Chrome and Edge on a computer translate on your device. Other browsers offer Google Translate.
- **Copy advert**: copies the title, link and full text, ready to paste into Claude for a fit check and a tailored CV.

## Get an email for strong matches

Each new strong match is emailed once to `SITE_EMAIL`, by the first check that finds it. Checks with nothing new send nothing. A job counts when it was posted in the last two days, is a strong fit, doesn't rule out sponsorship and doesn't need another language.

There is one thing to set up. GitHub can't send your email by itself, so the message goes out through a Gmail account:

1. Turn on 2-Step Verification for that Gmail account, then create an app password at `myaccount.google.com/apppasswords`.
2. Under **Settings > Secrets and variables > Actions**, add it as the secret `ALERT_APP_PASSWORD`.
3. Only if the app password belongs to a different account than `SITE_EMAIL`, add that Gmail address as `ALERT_FROM`.

The next check sends an email to say that alerts have started. To pause them, open **Settings > Email alerts > Pause or resume** on the site.

An app password opens the whole mailbox it belongs to, so a spare Gmail account is the safer sender. Google cancels app passwords when that account's main password changes. If an email can't be sent, the run is marked as failed after the site is published, and the next check tries again.

## The same tracker and resumes on every device

Your tracker and resumes are encrypted with your email and code before they are stored, and an encrypted copy is kept in a second, **private** repository. Sign in on any device and everything is there.

1. Create a new **private** repository called `vethuku-data`. Leave it empty.
2. Open `github.com/settings/personal-access-tokens/new` and create a fine-grained access key. Under **Repository access** choose **Only select repositories** and pick `vethuku-data`. Under **Permissions** give it **Contents: Read and write**.
3. In this repository, open **Settings > Secrets and variables > Actions** and save the key as `SYNC_TOKEN`.
4. Run the workflow once, then refresh the site. The side bar says when it last synced.

- **How the key reaches your devices:** the workflow puts it inside the encrypted job file, so only someone with your email and code can use it. It opens that one repository and nothing else.
- **When two devices change the same job:** the latest change wins. Changes made offline are sent when you are back online.
- **If you change your email or code:** sign in with the new one on a device you were already using. It locks everything again with the new code.
- **If you forget the code:** the encrypted data can't be opened by anyone. Keep the code in a password manager, and download a backup now and then.
- **When the key expires:** create a new one, replace the secret and run the workflow. Nothing is lost in the meantime.
- Another name for the repository goes in a secret called `SYNC_REPO`, as `owner/name`.

## Check the Workday employers from your Mac

Citi, Barclays, Morgan Stanley, Deutsche Bank, LSEG, Lloyds, G-Research and 14 other entries use Workday, which turns GitHub's shared servers away. Your Mac can check them instead, slowly, at 08:10 and 18:10. It sends an encrypted file to this repository and the site updates itself. If the Mac is asleep at those times, the check runs when it wakes.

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
| Job titles, visa and language checks | `collector/scoring.py` |
| Fit score, when you learn a new tool | The `SKILLS` list in `collector/scoring.py` |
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

Reed (UK) and Adzuna (UK, Germany, Netherlands) offer free API keys. Until a key is there they are listed under **Ready to connect** in Sources.

1. Reed: sign up at `reed.co.uk/developers/jobseeker`. Add the key under **Settings > Secrets and variables > Actions** as `REED_API_KEY`.
2. Adzuna: register at `developer.adzuna.com`. Add the two values as `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`.

Never put a key in a file here. LinkedIn, Indeed, Xing, StepStone and similar sites don't allow or offer automatic reading, so `config/platforms.json` holds a ready-made Python search for each.

## Employers found by name

`config/employers.json` is a plain list of company names. At each check, up to 400 names (these and every employer seen on a job board) are tried on the public career feeds of Personio, Teamtailor, Greenhouse, Ashby and Lever. When one has a feed, all its jobs join under **More employers** in Sources. Names without a feed are tried again after a month. To add a company, just add its name. A name can now and then belong to a different company with the same name, so look at the advert before you apply.

## Which jobs are kept

Every job in your countries whose advert mentions Python at least once, except internships and student jobs. Jobs outside the usual titles lose 25 points, so they stay below the strong matches. Choose **Any fit** on the Jobs page to see all of them.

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
