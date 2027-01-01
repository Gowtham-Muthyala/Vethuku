/* Part 15: what the Daily page shows. Add new items at the end of a list. Blank lines separate paragraphs, "- " starts a bullet, ~~~ wraps code. */
const t = String.raw;

export const QUOTES = [
  ["Chance favours only the prepared mind.", "Louis Pasteur, lecture at Lille, 1854"],
  ["The readiness is all.", "William Shakespeare, Hamlet"],
  ["We suffer more often in imagination than in reality.", "Seneca, Letters to Lucilius"],
  ["Little strokes fell great oaks.", "Benjamin Franklin, Poor Richard’s Almanack"],
  ["A wise man will make more opportunities than he finds.", "Francis Bacon, Essays"],
  ["Great works are performed, not by strength, but by perseverance.", "Samuel Johnson, Rasselas"],
  ["It is a capital mistake to theorise before one has data.", "Arthur Conan Doyle, A Scandal in Bohemia"],
  ["If there is no struggle, there is no progress.", "Frederick Douglass, speech of 1857"],
  ["Well done is better than well said.", "Benjamin Franklin, Poor Richard’s Almanack"],
  ["Our doubts are traitors, and make us lose the good we oft might win, by fearing to attempt.", "William Shakespeare, Measure for Measure"],
  ["I am not afraid of storms, for I am learning how to sail my ship.", "Louisa May Alcott, Little Women"],
  ["Fortune favours the bold.", "Virgil, Aeneid"],
  ["Nothing will ever be attempted, if all possible objections must be first overcome.", "Samuel Johnson, Rasselas"],
  ["Take nothing on its looks; take everything on evidence.", "Charles Dickens, Great Expectations"],
  ["To strive, to seek, to find, and not to yield.", "Alfred, Lord Tennyson, Ulysses"],
  ["Diligence is the mother of good luck.", "Benjamin Franklin, Poor Richard’s Almanack"],
  ["Nothing great was ever achieved without enthusiasm.", "Ralph Waldo Emerson, Circles"],
  ["Dripping water hollows out a stone.", "Ovid, Letters from the Black Sea"],
  ["Ignorance more frequently begets confidence than does knowledge.", "Charles Darwin, The Descent of Man"],
  ["The journey of a thousand li commenced with a single step.", "Lao Tzu, Tao Te Ching"],
  ["Trust thyself: every heart vibrates to that iron string.", "Ralph Waldo Emerson, Self-Reliance"],
  ["It is not the critic who counts.", "Theodore Roosevelt, speech in Paris, 1910"],
  ["If you know the enemy and know yourself, you need not fear the result of a hundred battles.", "Sun Tzu, The Art of War"],
  ["I am the master of my fate: I am the captain of my soul.", "W. E. Henley, Invictus"],
  ["If I have seen further it is by standing on the shoulders of Giants.", "Isaac Newton, letter to Robert Hooke, 1675"],
  ["They can because they think they can.", "Virgil, Aeneid"],
  ["Let us, then, be up and doing, with a heart for any fate.", "Henry Wadsworth Longfellow, A Psalm of Life"],
  ["Men are disturbed not by the things which happen, but by the opinions about the things.", "Epictetus, Enchiridion"],
  ["There is a tide in the affairs of men, which, taken at the flood, leads on to fortune.", "William Shakespeare, Julius Caesar"],
  ["Far better it is to dare mighty things, to win glorious triumphs, even though checkered by failure.", "Theodore Roosevelt, The Strenuous Life"],
  ["Slow but steady wins the race.", "Aesop, The Hare and the Tortoise"],
].map(([text, by]) => ({ text, by }));

// idea: the theory. use: how it works in an interview. today: one thing to do.
export const GAMES = [
  { title: "Backward induction", idea: "In a game with several steps, start from the last step and reason back to your first move.", use: "The last step is a hiring manager defending you to a panel. Decide which two or three reasons you want them to repeat, then let every answer lead there.", today: "Write the one sentence you want said about you after you leave the room. Check that your introduction supports it." },
  { title: "Costly signalling", idea: "A claim is believed when it would be hard to make if it were false.", use: "“I’m strong in Python” costs nothing to say. A number, a trade-off you rejected or a bug you caused and fixed is much harder to invent, so it carries weight.", today: "Take one line from your CV and add the detail only the person who did the work would know." },
  { title: "Your best alternative", idea: "In any negotiation, your strength is what happens if you walk away. This is often called a BATNA.", use: "With several live applications, each interview matters less, and you come across calmer. It also tells you which offers to refuse.", today: "Count your live processes. If there are fewer than three, send applications before you prepare any more." },
  { title: "The repeated game", idea: "People cooperate more when they expect to meet again, because today’s behaviour affects tomorrow.", use: "Recruiters and interviewers move between companies. A polite reply to a rejection is a move in a long game.", today: "Send one short thank-you to someone who rejected you or went quiet, and ask to be kept in mind." },
  { title: "Focal points", idea: "When people must agree without talking, they pick what stands out. Thomas Schelling called these focal points.", use: "Interviewers compare notes afterwards. If you give them one clear label, such as “the person who makes slow pipelines fast”, they will agree on it.", today: "Choose your label in under eight words and use it in the first minute of your introduction." },
  { title: "Screening", idea: "The side with less information designs questions that make the other side reveal what it knows.", use: "Most interview questions are screens. “Why are you leaving?” screens for conflict. Answer the worry behind the question as well as the words.", today: "Take three common questions and write the worry behind each one." },
  { title: "Screen them too", idea: "Information is missing on both sides, so you can also ask questions that separate good from bad.", use: "“What would make you say in six months that this hire went well?” A strong team answers at once. A vague answer tells you something too.", today: "Prepare two questions whose answers would change your decision." },
  { title: "Zero-sum or not", idea: "In a zero-sum game your gain is my loss. Most interviews aren’t like that: a good hire helps both sides.", use: "Treat a hard question as a problem you solve together. Say what you’re thinking, invite a correction and use the hint. Interviewers score that as teamwork.", today: "Practise one problem aloud, and stop twice to check an assumption as if someone were there." },
  { title: "Trading across issues", idea: "When two sides value things differently, both can gain by swapping what matters less for what matters more.", use: "Salary may be fixed by a band, while start date, relocation help, level or a review after six months may not be.", today: "List five parts of an offer and rank them. Know which two you’d give up." },
  { title: "The winner’s curse", idea: "The winner of an auction is often the one who overestimated the prize most.", use: "Beating many candidates for a job nobody else wanted can be a warning. Ask why the role is open and how long it has been.", today: "For your most exciting application, write down one fact that would make you turn it down." },
  { title: "Dominant strategies", idea: "A dominant move is best whatever the other side does.", use: "Some habits help with every interviewer: clarify before solving, state the trade-off, give the result first. Make them automatic and save your thinking for the rest.", today: "Answer one question with the result in the first sentence. Do it three times." },
  { title: "Cheap talk", idea: "Talk that is free and can’t be checked moves beliefs only when both sides want the same thing.", use: "“I’m passionate about this company” is cheap talk. Naming one thing in their product and what you’d ask about it isn’t.", today: "Find one specific fact about the next company you’ll speak to and turn it into a question." },
  { title: "Common knowledge", idea: "It’s not enough that we both know something. I must know that you know it, or we act differently.", use: "In a design round, say your assumptions aloud and get a nod: “I’ll assume ten thousand users and daily data. Is that fair?” You’re now solving the same problem.", today: "Write four assumptions you’d confirm at the start of any design question." },
  { title: "Credible commitment", idea: "A promise works when the other side can see that you’ll keep it.", use: "“I can start eight weeks after an offer, and my notice is confirmed” beats “I’m flexible”. Clear facts about notice, location and visa remove risk for them.", today: "Write your notice period, location and sponsorship need in two plain sentences." },
  { title: "Optimal stopping", idea: "When options arrive one by one, look at some first to learn the market, then take the next one that beats them all.", use: "Don’t put your dream company first. Early interviews teach you the questions and your own weak spots.", today: "Order your pipeline so that one lower-stakes interview comes before the one you want most." },
  { title: "Who names a number first", idea: "With little information, the first number can give away your limit. With good information, it sets the range.", use: "Early on, ask for the band. Once you know the market rate, give a researched range with your real target near the bottom of it.", today: "Look up the salary range for one target role and city, and practise saying it without apologising." },
  { title: "Patience is power", idea: "In bargaining by turns, the side that can wait longer usually gets the better deal.", use: "You don’t need to accept on the call. “Thank you, I’m really pleased. May I have it in writing and reply by Thursday?” is normal and costs you nothing.", today: "Say that sentence aloud until it sounds natural." },
  { title: "The stag hunt", idea: "A big shared prize needs everyone to commit. If anyone doubts the others, they settle for a small safe one.", use: "Teams hire people who make others willing to commit. Tell a story where you lowered the risk for others: a prototype, a rollback plan, a first slice.", today: "Find one example where people followed because you made it safe to." },
  { title: "Minimise regret", idea: "When you can’t judge the odds, choose the move whose worst case you’d regret least.", use: "Stuck on a coding question? A simple working answer now and a better one after beats silence while you hunt for the perfect one.", today: "Solve one problem by brute force in five minutes, then improve it." },
  { title: "Tit for tat", idea: "Start by cooperating, then mirror the other side. In repeated games this simple rule does very well.", use: "Match the interviewer’s pace and depth. If they’re brief, be brief and offer more. If they dig into detail, go with them.", today: "Prepare one project in three lengths: 20 seconds, one minute and three minutes." },
];

export const TECHNICAL = [
  { title: "Fetch 500 prices quickly", problem: t`This coroutine takes about 100 seconds for 500 symbols, because each call waits 0.2 seconds. The service allows 20 requests at once. Make it fast and safe.

~~~
async def load(symbols):
    return [await fetch(s) for s in symbols]
~~~`, solution: t`The awaits run one after another. Start them together and let a semaphore hold the limit at 20. That gives 25 rounds of 0.2 seconds, so about 5 seconds.

~~~python
import asyncio

async def load(symbols, fetch, limit=20):
    gate = asyncio.Semaphore(limit)

    async def one(symbol):
        async with gate:
            return await fetch(symbol)

    return await asyncio.gather(*(one(s) for s in symbols), return_exceptions=True)
~~~

Say these aloud:

- gather keeps the input order.
- return_exceptions=True stops one failure from losing the other 499. Check the results for exceptions afterwards.
- Real code also needs a timeout on each call.` },
  { title: "Latest order for each customer", problem: t`Table orders(id, customer_id, created_at, amount). Return each customer’s most recent order, one row each, even when two orders share the same time.`, solution: t`~~~sql
SELECT id, customer_id, created_at, amount
FROM (
  SELECT o.*, ROW_NUMBER() OVER (
           PARTITION BY customer_id ORDER BY created_at DESC, id DESC) AS rn
  FROM orders o
) ranked
WHERE rn = 1;
~~~

- ROW_NUMBER gives exactly one first row. RANK would return both rows on a tie.
- The id in the ORDER BY makes the result the same every time.
- An index on (customer_id, created_at DESC, id DESC) lets the database avoid a big sort.

Common mistake: joining to MAX(created_at), which returns two rows when times tie.` },
  { title: "Build an LRU cache", problem: t`Write a cache with a fixed size. get and put must both be O(1). When it’s full, drop the item used longest ago.`, solution: t`A dictionary gives O(1) lookup, and an ordered one also remembers the order of use.

~~~python
from collections import OrderedDict

class LRUCache:
    def __init__(self, size):
        self.size, self.items = size, OrderedDict()

    def get(self, key, default=None):
        if key not in self.items:
            return default
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key, value):
        self.items[key] = value
        self.items.move_to_end(key)
        if len(self.items) > self.size:
            self.items.popitem(last=False)
~~~

If they ask you to build it without OrderedDict, use a dictionary that points into a doubly linked list. Also mention functools.lru_cache for functions, and that this class needs a lock if threads share it.` },
  { title: "A list that remembers too much", problem: t`What do these two calls print, why, and how do you fix it?

~~~
def add_trade(trade, book=[]):
    book.append(trade)
    return book

print(add_trade("A"))
print(add_trade("B"))
~~~`, solution: t`It prints ['A'] and then ['A', 'B'].

Default values are created once, when the function is defined. Every call without a book shares that one list.

~~~python
def add_trade(trade, book=None):
    book = [] if book is None else book
    book.append(trade)
    return book
~~~

- Use “is None” and not “book or []”. An empty list passed in by the caller is falsy, so “or” would quietly replace it.
- The same trap exists in dataclasses. Use field(default_factory=list) there.` },
  { title: "Merge overlapping intervals", problem: t`Given booked time ranges such as [(1, 3), (2, 6), (8, 10), (10, 12)], merge those that overlap or touch. Expected: [(1, 6), (8, 12)].`, solution: t`Sort by start. After that, a range can only overlap the last one you kept.

~~~python
def merge(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged
~~~

Time is O(n log n) for the sort, and space is O(n).

- The max matters: (1, 10) followed by (2, 3) must stay (1, 10).
- Ask whether touching ranges count as overlapping. If they don’t, change <= to <.` },
  { title: "Total a 50 GB file", problem: t`A 50 GB CSV has the columns region and amount. Your machine has 8 GB of memory. Produce the total for each region.`, solution: t`The answer is tiny, because there are few regions. Only the input is big, so read it in pieces and keep the running totals.

~~~python
import pandas as pd

def totals(path, rows=1_000_000):
    result = pd.Series(dtype="float64")
    for chunk in pd.read_csv(path, usecols=["region", "amount"], chunksize=rows):
        result = result.add(chunk.groupby("region")["amount"].sum(), fill_value=0)
    return result.sort_index()
~~~

- usecols avoids reading columns you don’t need.
- Sums and counts combine across pieces. A median doesn’t, and a mean needs its sum and count kept separately.
- For repeated use, convert the file to Parquet and query it with DuckDB or Polars.
- For exact money, don’t sum floats. Use whole pence.` },
  { title: "Find login streaks", problem: t`Table logins(user_id, day) has at most one row for each user and day. Find users who logged in at least three days in a row, with the start and length of each streak.`, solution: t`This is the “gaps and islands” pattern. Within a streak, the date and the row number both go up by one, so their difference stays the same.

~~~sql
WITH numbered AS (
  SELECT user_id, day,
         julianday(day) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS island
  FROM logins
)
SELECT user_id, MIN(day) AS started, COUNT(*) AS days
FROM numbered
GROUP BY user_id, island
HAVING COUNT(*) >= 3
ORDER BY user_id, started;
~~~

julianday is SQLite. In PostgreSQL, write day - ROW_NUMBER() OVER (...)::int, which gives a date.

If a user could have two rows for one day, remove duplicates first, or the numbering breaks.` },
  { title: "Retry a flaky call", problem: t`Write a decorator that retries a function up to four times with growing waits. It should retry only the errors you name and raise the last error if all attempts fail.`, solution: t`~~~python
import functools, random, time

def retry(errors, attempts=4, base=0.5, sleep=time.sleep):
    def wrap(func):
        @functools.wraps(func)
        def run(*args, **kwargs):
            for n in range(attempts):
                try:
                    return func(*args, **kwargs)
                except errors:
                    if n == attempts - 1:
                        raise
                    sleep(random.uniform(0, base * 2 ** n))
        return run
    return wrap
~~~

- The random part, called jitter, stops many clients from retrying at the same moment.
- Retry only what may pass: timeouts, 429 and 503. Never a 400.
- Retry only actions that are safe to repeat. A payment needs an idempotency key first.
- Passing sleep in makes it easy to test.` },
  { title: "Threads, processes or asyncio?", problem: t`Choose for each job and give the reason:

- Calling 300 web APIs
- Pricing 10,000 options in pure Python
- Using an old blocking database driver for 20 queries
- Multiplying large NumPy matrices`, solution: t`- 300 APIs: asyncio. The time goes on waiting, and one thread can wait for hundreds of calls cheaply.
- Option pricing in pure Python: processes. In standard CPython the GIL lets one thread run Python code at a time, so threads won’t speed it up. Try NumPy first, because that may remove the need.
- Blocking driver: a thread pool. The driver releases the GIL while it waits, and it can’t be awaited.
- NumPy matrices: often nothing. NumPy releases the GIL for this and its maths library already uses several cores.

Mention two costs: data sent to processes is pickled, and one blocking call inside asyncio stops everything.

Recent Python versions also offer an optional build without the GIL, so check which one you run.` },
  { title: "Count subarrays with a given sum", problem: t`Given a list of integers, which may be negative, count the continuous runs that add up to k. For [1, 2, 3, -3, 3] and k = 3 the answer is 5.`, solution: t`If the running total is now T, each earlier point where it was T − k marks the start of a run that adds to k. Count those as you go.

~~~python
from collections import defaultdict

def count_runs(numbers, k):
    seen, total, found = defaultdict(int), 0, 0
    seen[0] = 1
    for n in numbers:
        total += n
        found += seen[total - k]
        seen[total] += 1
    return found
~~~

Time and space are O(n). Checking every pair would be O(n²).

- seen[0] = 1 covers runs that start at the first item.
- A sliding window fails here, because negative numbers mean the sum can fall as the window grows.` },
  { title: "Top three salaries in each team", problem: t`Table staff(name, team, salary). List everyone whose salary is one of the three highest different salaries in their team.`, solution: t`“Different salaries” is the clue. People on the same pay share a place and the next place isn’t skipped, which is DENSE_RANK.

~~~sql
SELECT team, name, salary
FROM (
  SELECT s.*, DENSE_RANK() OVER (PARTITION BY team ORDER BY salary DESC) AS place
  FROM staff s
) ranked
WHERE place <= 3
ORDER BY team, salary DESC, name;
~~~

For salaries 90, 90, 80, 70:

- ROW_NUMBER gives 1, 2, 3, 4
- RANK gives 1, 1, 3, 4
- DENSE_RANK gives 1, 1, 2, 3

You can’t put the window function in WHERE, because WHERE runs before it. That’s why the inner query is needed.` },
  { title: "Limit calls per user", problem: t`Write allow(user, now), which returns True for at most 5 calls in any 60 seconds for each user.`, solution: t`Keep the times of recent calls, drop the old ones from the left and count what’s left.

~~~python
from collections import defaultdict, deque

class Limiter:
    def __init__(self, calls=5, seconds=60):
        self.calls, self.seconds, self.log = calls, seconds, defaultdict(deque)

    def allow(self, user, now):
        times = self.log[user]
        while times and now - times[0] >= self.seconds:
            times.popleft()
        if len(times) >= self.calls:
            return False
        times.append(now)
        return True
~~~

- A fixed window that resets each minute is simpler, but it lets 10 calls through around the reset.
- Use time.monotonic() for now, so that clock changes don’t matter.
- With several servers, move this to Redis and make the check and the write one atomic step.
- Users who never return leave empty queues behind, so clean them up.` },
  { title: "A join that doubled the revenue", problem: t`After this line, total revenue went up by 8%. No error appeared. What happened, and how do you stop it from happening again?

~~~
df = trades.merge(clients, on="client_id", how="left")
~~~`, solution: t`Some client_id values appear more than once in clients. Each matching trade is then repeated, so its revenue is counted twice.

Find the cause:

~~~
clients[clients.duplicated("client_id", keep=False)]
~~~

Then make pandas check it every time:

~~~python
def add_clients(trades, clients):
    return trades.merge(clients, on="client_id", how="left", validate="many_to_one")
~~~

- validate raises an error as soon as the right side has duplicates.
- Don’t just call drop_duplicates. Ask why there are two rows. It may be a history table that needs a date in the join.
- Comparing the row count and the revenue before and after is a cheap extra check.` },
  { title: "Order tasks by dependency", problem: t`Given needs = {"report": ["clean"], "clean": ["load"], "load": []}, return an order in which every task comes after what it needs. Raise an error if there’s a loop.`, solution: t`Start with tasks that need nothing. Each time one finishes, release those that were waiting for it. This is Kahn’s algorithm.

~~~python
from collections import defaultdict, deque

def order(needs):
    waiting, after = {}, defaultdict(list)
    for task, required in needs.items():
        waiting[task] = len(set(required))
        for one in set(required):
            after[one].append(task)
            waiting.setdefault(one, len(set(needs.get(one, []))))
    ready, done = deque(t for t, n in waiting.items() if n == 0), []
    while ready:
        task = ready.popleft()
        done.append(task)
        for later in after[task]:
            waiting[later] -= 1
            if waiting[later] == 0:
                ready.append(later)
    if len(done) < len(waiting):
        raise ValueError("The tasks depend on each other in a loop")
    return done
~~~

Time is O(tasks + links). Airflow works on the same idea. In real code, Python’s graphlib.TopologicalSorter already does this.` },
  { title: "The index nobody uses", problem: t`There’s an index on orders(created_at), but this query still reads the whole table. Why, and what would you change?

~~~
SELECT * FROM orders WHERE DATE(created_at) = '2026-12-01';
~~~`, solution: t`The index is sorted by created_at, but the query asks about DATE(created_at). The database must work that out for every row, so it can’t jump to the right place.

Ask for a range instead:

~~~sql
SELECT * FROM orders
WHERE created_at >= '2026-12-01' AND created_at < '2026-12-02';
~~~

- Check with EXPLAIN before and after.
- If you can’t change the query, create an index on the expression itself.
- The same thing happens with LOWER(email), with LIKE '%abc' and when types don’t match.
- A full read can still be right. If a filter matches a large share of the table, the index is slower.` },
  { title: "Worst fall from a peak", problem: t`Given daily portfolio values, find the maximum drawdown: the largest percentage fall from an earlier peak. For [100, 120, 90, 130, 104] the answer is 0.25.`, solution: t`Walk through once and remember the highest value so far.

~~~python
def max_drawdown(values):
    peak, worst = float("-inf"), 0.0
    for value in values:
        peak = max(peak, value)
        worst = max(worst, (peak - value) / peak)
    return worst
~~~

Time is O(n) and memory is O(1). Here the worst fall is from 120 to 90.

With pandas: (1 - s / s.cummax()).max()

- Maximum minus minimum is wrong, because the minimum may come before the maximum.
- Ask about deposits and withdrawals. A withdrawal looks like a loss, so use returns and not raw balances.
- It assumes that values are above zero.` },
  { title: "Two withdrawals at once", problem: t`A balance is 100. Two requests each withdraw 80 at the same moment and both succeed. Explain how, and give two fixes.

~~~
balance = read_balance(account)
if balance >= 80:
    write_balance(account, balance - 80)
~~~`, solution: t`Both requests read 100 before either writes. Both pass the check and both write 20, so 160 left an account that held 100. This is a lost update.

Fix 1: let the database check and write in one step.

~~~sql
UPDATE accounts SET balance = balance - 80
WHERE id = 1 AND balance >= 80;
~~~

If it changed 0 rows, refuse the withdrawal.

Fix 2: lock the row with SELECT ... FOR UPDATE inside a transaction, check, then write. Use this when the rules are more complex.

- A lock in Python isn’t enough, because several servers don’t share it.
- Add a CHECK (balance >= 0) constraint as a last line of defence.` },
  { title: "A rolling average that cheats", problem: t`You need a feature for each store and day: average sales over the previous 7 rows. This version makes the model look too good in testing. Why?

~~~
df["avg7"] = df["sales"].rolling(7).mean()
~~~`, solution: t`There are two bugs. The window includes today’s sales, which is the value you want to predict. It also runs across stores, so one store’s numbers leak into the next.

~~~python
def add_avg7(df):
    df = df.sort_values(["store", "day"])
    df["avg7"] = df.groupby("store")["sales"].transform(
        lambda s: s.shift(1).rolling(7, min_periods=1).mean())
    return df
~~~

- shift(1) makes sure that only earlier rows are used.
- Sort first, because rolling follows row order.
- Seven rows are seven days only when no day is missing. Otherwise fill in the calendar first.
- Split training and test data by date, never at random.` },
  { title: "Top k words in a stream", problem: t`Return the k most frequent words from a very long stream. Break ties alphabetically.`, solution: t`Count everything, then keep only the best k with a heap. There’s no need to sort every word.

~~~python
import heapq
from collections import Counter

def top_words(words, k):
    counts = Counter(words)
    return heapq.nsmallest(k, counts, key=lambda w: (-counts[w], w))
~~~

With n words and u different ones, this takes O(n + u log k).

- The key (-count, word) puts the highest count first and then sorts by letter.
- Counter.most_common(k) is simpler, but it doesn’t promise alphabetical order on ties.
- If even the different words don’t fit in memory, split them by hash across machines, or accept an estimate with a count-min sketch.` },
  { title: "Money that doesn’t add up", problem: t`0.1 + 0.2 == 0.3 is False in Python. You must split £100.00 between 3 people so that the parts add up to exactly £100.00. How?`, solution: t`Floats are stored in binary, where 0.1 has no exact form. Work in whole pence and hand out the pennies that are left over.

~~~python
def split(pence, people):
    share, left = divmod(pence, people)
    return [share + (1 if n < left else 0) for n in range(people)]
~~~

split(10000, 3) gives 3334, 3333 and 3333.

- Use whole pence or Decimal for money. Build it as Decimal("0.1") and not Decimal(0.1).
- In the database use NUMERIC and not FLOAT.
- Agree on a rounding rule and on who gets the extra penny.
- To compare floats in scientific work, use math.isclose.` },
];

// The sample answers are invented. They show the shape, so replace every detail with a true one.
const SAMPLE = "Sample answer, with invented details to replace with your own:";
export const BEHAVIOURAL = [
  { title: "Tell me about yourself", problem: "You have 90 seconds. Answer without repeating your CV.", solution: t`They want to know why you fit this role and whether you can sort what matters.

- Now: your role and the one thing you’re known for.
- Proof: one result with a number.
- Next: why this job is the obvious step.

${SAMPLE}

“I’m a Python engineer who builds the data pipelines an operations team relies on each morning. Last year I rebuilt the slowest one, and it went from two hours to ten minutes. I’ve enjoyed the engineering side most, and that’s why a team building pricing services caught my eye.”

Stop there. A short answer invites the question you want.` },
  { title: "A conflict with a colleague", problem: "Tell me about a time you disagreed with someone at work. What happened?", solution: t`They’re checking that you argue about the problem and not the person.

- Describe the other view fairly. This is where most answers fail.
- Say what you did to settle it: a test, data or a smaller trial.
- Finish with the result and how you worked together afterwards.

${SAMPLE}

“A colleague wanted to rewrite a job in Spark. I thought the data was too small. He was worried about growth, which was fair. We timed both versions on twice the data, and plain Python was faster, so we kept it and agreed the size at which we’d switch. He reviewed my next two designs.”

Avoid a story where you were simply right.` },
  { title: "A real failure", problem: "Tell me about something you got wrong at work.", solution: t`They want ownership and a changed habit. “I work too hard” scores nothing.

- Choose a real mistake with a limited cost.
- Say “I”, and say it early.
- Give most of the time to the repair and the prevention.

${SAMPLE}

“I released a change on a Friday and didn’t tell the team that used the output. A column name had changed and their Monday report broke. I rolled it back in 20 minutes and told them myself. Since then, a check compares columns before each release, and I announce changes two days ahead.”

Test yourself: could someone else have given the same answer? If so, add detail.` },
  { title: "Too much to do", problem: "Three people each say their request is urgent. How do you decide?", solution: t`They want a method, and they want to hear that you tell people early.

- Ask what breaks, for whom and when.
- Rank by cost of delay, not by who is loudest.
- Tell everyone the order and the dates, and let your manager overrule it.

${SAMPLE}

“I had a broken client report, a new feature and an audit request on one day. The report was blocking people right then, the audit had a fixed date, and the feature could wait. I sent all three people one message with the order and times. The feature owner moved by two days without a problem, because he knew that morning.”

The last sentence is the point: early news is cheap.` },
  { title: "Why do you want to leave?", problem: "Why are you looking for a new job?", solution: t`They’re listening for bitterness, and for whether you’d leave them for the same reason.

- One sentence of thanks for the current job.
- What you want more of, never what you’re escaping.
- Link it to something specific in this role.

${SAMPLE}

“I’ve learned a lot about running reliable data jobs here. I’d like to spend more of my time on the services behind them, with people who have done it at a larger scale. Your advert says this team owns its services in production, and that’s the part I want.”

If money is part of it, say so only when asked, and keep it short.` },
  { title: "Influence without authority", problem: "Tell me about a time you got people to change something when you weren’t in charge.", solution: t`They want to see how you move people who can say no.

- What did they care about? Start there.
- What did you do to make saying yes easy?
- Who owned the result in the end?

${SAMPLE}

“Our team merged code without tests. Asking hadn’t worked, so I added tests to the one module that broke most often. They caught two bugs in the first month. I showed that in our weekly meeting and offered to pair with anyone who wanted the same. By the end of the quarter the team had made it a rule, and it wasn’t my rule any more.”` },
  { title: "Bad news for a stakeholder", problem: "You’ll miss a deadline that a senior person is counting on. What do you do?", solution: t`They want to hear “early”, “options” and “no surprises”.

- Tell them as soon as it’s likely, not when it’s certain.
- Lead with the effect on them, and explain the cause after.
- Bring two or three choices and your recommendation.

${SAMPLE}

“A supplier changed its data format a week before a board report. I told the director that day that the full report would be four days late. I offered the main figures on time with the detail later, or everything late. She took the first option. We delivered both parts on the new dates, and I added a check for format changes.”` },
  { title: "Learning something fast", problem: "Tell me about a time you had to learn a new technology quickly.", solution: t`They care about how you learn, because the tools will change again.

- The need and the deadline.
- How you chose what not to learn.
- What you built with it, and how you checked that it was right.

${SAMPLE}

“I had two weeks to put a model behind an API and had never used FastAPI. I skipped most of the documentation, built one endpoint on day one and asked a colleague to tear it apart on day two. That showed me that validation and timeouts mattered most. It went live on time. I wrote down what I’d learned, and the next person needed two days.”` },
  { title: "Unclear requirements", problem: "You’re asked to “build a dashboard for sales”. Nothing else is known. What do you do?", solution: t`They’re checking that you don’t start coding, and also that you don’t wait for a perfect brief.

- Ask which decision it will support, and who will make it.
- Show something rough within days.
- Write down what’s out of scope.

${SAMPLE}

“I asked the sales lead what she’d do differently on a Monday if she had it. The answer was: call customers whose orders had dropped. So the first version was a list of 20 names and no charts. She used it that week. Two of the five charts that people had asked for were never needed.”

The question about the decision is the strongest part.` },
  { title: "Feedback that hurt", problem: "Tell me about critical feedback you received.", solution: t`They’re testing whether you can be coached.

- Give the feedback in their words, without defending yourself.
- Say what you did in the next two weeks.
- Show how you know that it worked.

${SAMPLE}

“My manager said my updates were so detailed that she couldn’t find the problem in them. I was a little stung, because I thought the detail was helpful. I started putting the status and the one decision I needed in the first two lines. A month later she forwarded one to her own manager without changing it.”

Admitting that it stung makes it believable.` },
  { title: "Your proudest work", problem: "Which project are you most proud of, and why?", solution: t`They want to see what you value, and they’ll dig into the detail. Choose one you can discuss for ten minutes.

- The problem, in words a non-engineer would follow.
- The hard choice and what you gave up.
- The result, and your own part in it.

${SAMPLE}

“A monthly check took two people three days by hand. I automated it, but the hard part was trust. So for two months it ran beside the manual version and I explained every difference. That made it slower to finish, but when we switched, nobody asked to go back.”

Prepare for “what would you do differently?”. It nearly always follows.` },
  { title: "Production is down", problem: "Walk me through an incident that you handled.", solution: t`They want calm and order: limit the damage first, find the cause later.

- How you knew, and who you told.
- What you did to stop the harm, even if it was only a rollback.
- The cause, and what makes a repeat unlikely.

${SAMPLE}

“At 9 am a feed stopped, and reports showed yesterday’s prices. I put a notice on the report first, so that nobody acted on old numbers. Then I switched to the backup source, which took 15 minutes. An expired certificate was the cause. We now get a warning 30 days before any certificate ends.”

Don’t blame anyone. Say what the system allowed to happen.` },
  { title: "Your weakness", problem: "What’s your biggest weakness?", solution: t`They want honesty and a working plan. Choose something real that isn’t the centre of this job.

- Name it plainly.
- Give one moment when it cost you something.
- Describe the habit that now controls it, and how far you’ve got.

${SAMPLE}

“I hold on to a problem too long before I ask for help. Last spring that cost me two days on something a colleague knew straight away. Now I give myself an hour. Then I write the question down and send it. Writing it out often solves it, and my manager has noticed fewer silent days.”

Never use a strength in disguise. Interviewers have heard them all.` },
  { title: "Why this company?", problem: "Why do you want to work here and not somewhere else?", solution: t`They’re checking for effort. An answer that fits any company fails.

- One specific fact about their product, team or engineering.
- Why it matters to you.
- What you’d bring to it.

${SAMPLE}

“I read your post about moving price calculations from a nightly batch to live. I’ve felt that problem from the other side, as the person explaining to users why the numbers were a day old. I’d like to work on that change, and I know which checks stop people losing trust while it happens.”

Spend 15 minutes on their engineering blog and the advert. That’s enough.` },
  { title: "Helping someone grow", problem: "Tell me about a time you helped a colleague improve.", solution: t`For senior roles they want proof that the team gets better around you.

- What the person found hard, told with respect.
- What you did, and where you held back.
- What they can now do without you.

${SAMPLE}

“A new colleague’s code came back from review again and again. I saw that she was guessing what reviewers wanted, so we spent half an hour each week reviewing other people’s code together. After six weeks hers usually passed first time. Now she runs that session for newer people, and I don’t attend.”

The best ending is that you’re no longer needed.` },
  { title: "You disagree with your manager", problem: "Your manager makes a decision that you think is wrong. What do you do?", solution: t`They want someone who speaks up once, clearly, and then commits.

- Ask first. Your manager may know something you don’t.
- Make the case in private, with the risk and another option.
- Once it’s decided, support it fully. The exception is anything unsafe or dishonest.

${SAMPLE}

“My manager wanted to skip a test run to meet a date. I said that I was worried about one table and asked for half a day to test just that. He agreed. If he’d said no, I’d have written down the risk, prepared a rollback and gone ahead.”

The last sentence shows that you can lose an argument well.` },
  { title: "Working across time zones", problem: "How do you work well with people you rarely meet in person?", solution: t`They want habits and not attitudes, especially if you’ll be moving country or working remotely.

- Write so that someone can act while you sleep.
- Keep decisions where everyone can find them.
- Use calls for disagreement and for getting to know people.

${SAMPLE}

“Our testers were five hours behind us. A question sent at 4 pm used to cost a day. I began ending each day with a note: what’s done, what’s stuck and what I need from whom. Questions got answered overnight. We kept one weekly call with no agenda, and that’s where most misunderstandings were cleared up.”` },
  { title: "Improving a process", problem: "Tell me about something you improved that nobody asked you to fix.", solution: t`They want initiative with judgement: worth fixing, and agreed with the right person.

- How you noticed it, and what it cost.
- The smallest version that you tried.
- The saving, and who keeps it running.

${SAMPLE}

“Each release needed a checklist of 14 manual steps, and about one in five had a mistake. I timed it at 40 minutes, showed my lead the number and asked for a day. The script did ten of the steps. We’ve had one failed release since, and the script belongs to the team and is in our repository.”

Knowing the cost before you start is what sets this apart from tinkering.` },
  { title: "Deciding without enough information", problem: "Tell me about a decision you had to make with incomplete data.", solution: t`They want to see how you handle risk.

- What you knew, what you didn’t and why waiting would cost more.
- Whether it could be undone. That decides how careful to be.
- The signal that would have changed your mind.

${SAMPLE}

“We had to choose a data supplier in a week, and a full test needed a month. I checked the 50 records that mattered most and found three errors in one supplier and none in the other. We signed for three months instead of a year. I agreed an error rate at which we’d leave, and we never reached it.”

“Could it be undone?” is a strong phrase to use in the room.` },
  { title: "Do you have questions for us?", problem: "The interviewer asks whether you have any questions. Saying no is a mistake. What do you ask?", solution: t`Your questions show how you think about the job. Ask two or three, and choose them for the person in front of you.

To an engineer:

- What’s the part of the system that you’d most like to fix?
- What happens between writing code and it running in production?

To the hiring manager:

- What would make you say in six months that this hire went well?
- What’s the hardest thing about this role that the advert doesn’t mention?

To finish:

- Is there anything in my background that you’d like me to say more about?

The last one gives you a chance to answer a doubt before they discuss you. Leave salary and leave for the recruiter.` },
];

export const DESIGN = [
  { title: "A daily price pipeline", problem: t`Five suppliers send price files overnight, in different formats and at different times. Analysts need one clean table by 7 am. Files arrive late, twice or with errors.`, solution: t`Clarify: how many rows, who is hurt if it’s late, and whether old prices can be corrected.

Flow:

- Land each file unchanged in object storage, with its supplier, date and arrival time.
- Parse each supplier into one shared layout.
- Check row counts, missing values, and price moves that look too large.
- Load into a staging table, then swap it into the live table in one transaction.

Key decisions:

- Running it twice must be safe: replace the partition for that supplier and date, and never append.
- Bad rows go to a quarantine table with a reason. One bad row doesn’t stop the file.
- At 6:30, if a supplier is missing, publish with the last good price and mark it as old.

Trade-off: marking old prices keeps analysts working, but someone must notice. Show the mark in the table itself and not only in an alert.` },
  { title: "URL shortener", problem: "Design a service that turns long links into short ones. It creates 100 million links a year and is read 100 times more often than it’s written.", solution: t`Size it: 100 million a year is about 3 writes a second and 300 reads a second on average. Plan for ten times that at peak. This is a small system, so say so.

Design:

- Make the code from a unique number written in base 62. Seven characters give about 3.5 trillion codes.
- Store code, link, owner and expiry in one database table, with the code as the key.
- Put a cache in front, because a few links get most of the traffic.

Key decisions:

- Counter or random code? A counter never collides but can be guessed. Shuffle the number or use random codes if links are private.
- Redirect with 302 if you need to count clicks. Browsers remember a 301 and skip you.
- Send click events to a queue, so that counting never slows a redirect.

Ask about abuse: check links against a list of known bad sites.` },
  { title: "Rate limiter for an API", problem: "Your API runs on 20 servers. Each customer may make 100 requests a minute. Design the limit.", solution: t`Clarify: must the limit be exact, and what should happen if the limiter itself fails?

Design:

- Keep a token bucket for each customer in Redis: tokens left and time of last refill.
- Do the refill, the check and the take in one Lua script, so that two servers can’t spend the same token.
- Refuse with 429 and a Retry-After header.

Key decisions:

- A token bucket allows short bursts and stores two numbers. A log of every request is exact but uses far more memory.
- If Redis is down, most APIs should let requests through and raise an alert. For a login page, refuse instead.
- To save a network trip on each request, servers can take tokens in small batches. The limit is then slightly loose.

Say which one you’d choose: for 100 a minute, the simple Redis version is enough.` },
  { title: "Payments that never charge twice", problem: "A customer presses Pay, the network drops and the app tries again. Design the payment endpoint so that the card is charged once.", solution: t`The rule: one intention to pay, one charge, however many requests arrive.

Design:

- The app creates a unique key when the customer opens the payment page and sends it with every attempt.
- The server inserts that key into a table with a unique constraint. If the insert fails, it returns the saved result.
- It calls the card provider with the same key, because providers support this too.
- It saves the result and returns it.

The hard case is a crash after the card was charged and before the result was saved:

- Keep a state for each payment: started, charged, failed.
- A background job looks at payments stuck in “started” and asks the provider what happened.

Also: compare the amount when a key comes back. The same key with another amount is an error. Record every change in a ledger that is only ever added to.` },
  { title: "Match trades between two systems", problem: "Each day, 2 million trades in your system must be compared with a bank’s file. Show what’s missing or different, and let people resolve it.", solution: t`Clarify: what identifies a trade on both sides, and how big a difference is acceptable?

Flow:

- Load both sides into the same layout: same ids, currencies, time zone and rounding.
- Match on the exact id first. Then match what’s left on account, instrument, quantity and date.
- Sort results into matched, different, only ours and only theirs.
- Show the differences as cases with an owner, a reason and a history.

Key decisions:

- 2 million rows is one SQL join. It doesn’t need Spark.
- Keep tolerances in a table with a date, so that you can explain an old result.
- When yesterday’s missing trade arrives today, close the case automatically.
- Save both input files for each run, so that auditors can repeat it.

Measure the share matched automatically and the age of open cases. The age is what managers care about.` },
  { title: "Notification service", problem: "Ten teams want to send emails, texts and app alerts to 5 million users. Design one shared service.", solution: t`Clarify: what’s urgent (security codes) and what isn’t (offers)?

Design:

- One API that takes a user, a template, its data and a priority. It saves the request and replies straight away.
- Separate queues for urgent and normal, and for each channel.
- Workers check the user’s preferences and quiet hours, fill in the template and call the provider.
- Providers report back, and the status is saved.

Key decisions:

- Separate queues stop a campaign of 5 million emails from delaying a security code.
- Delivery is “at least once”, so give each message a key and skip ones already sent.
- Retry with growing waits, then park failures where someone can look at them.
- Have a second provider for security codes.

Ask about consent. Marketing messages need it, and an unsubscribe must work at once.` },
  { title: "Answers from company documents", problem: "Staff want to ask questions and get answers from 200,000 internal documents, with sources. Some documents are restricted.", solution: t`Prepare:

- Extract the text, split it by heading into passages and keep title, date, link and access rules with each one.
- Store an embedding and a keyword index for each passage.

Answer:

- Search both ways, because keywords find codes and names that embeddings miss.
- Filter by the person’s access before the model sees anything.
- Rerank, pass on the best few passages and ask for an answer that cites them.
- If nothing relevant is found, say so and don’t answer.

Key decisions:

- Access rules are checked at search time. Asking a model to keep secrets isn’t security.
- When a document changes, replace its passages and remove the old ones.
- Build a set of about 100 real questions with known answers before you tune anything. Measure search and answers separately.

Treat document text as information only. It may contain instructions aimed at the model.` },
  { title: "Job scheduler", problem: "Run 10,000 scheduled jobs a day. Each must run on time, must not be lost and must not run twice at once. Servers can crash.", solution: t`Design:

- Store jobs in a database: schedule, next run time, state and owner.
- Every few seconds, schedulers pick due jobs and put them on a queue.
- Workers take a job, run it and report the result.

Key decisions:

- Two schedulers mustn’t pick the same job. Use SELECT ... FOR UPDATE SKIP LOCKED and change the state in the same transaction.
- A worker holds a lease and renews it while it works. If it crashes, the lease ends and another worker takes over.
- A slow worker may wake after its lease has ended. So jobs must be safe to repeat, or must carry a number that lets the target refuse old owners.
- Decide what happens after downtime: run every missed time, or only the latest.

Say plainly that “exactly once” isn’t possible in general. You get “at least once” and make repeats harmless.

Watch the delay between planned and real start. It’s the first thing to grow.` },
  { title: "Overnight risk calculation", problem: "Value 500,000 positions under 1,000 scenarios before 6 am. One valuation takes about 1 millisecond.", solution: t`Size it first: 500 million valuations at 1 ms is 500,000 seconds of work, about 139 core hours. To finish in 2 hours you need about 70 cores, so plan for 120 to allow for failures.

Design:

- Freeze the inputs at the start: positions, prices and model version, all with one run id.
- Split the work into tasks of about one minute each.
- Workers take tasks from a queue and write results to files named by run and task.
- A last step adds up the results and checks that every task is there.

Key decisions:

- Vectorise before adding machines. One NumPy call over 1,000 scenarios may be far faster than 1,000 calls.
- Tasks write to a fixed name, so repeating one overwrites it and doesn’t double it.
- Cheap machines that can disappear are fine, because lost tasks go back on the queue.
- If one position fails, report it and finish the rest.

Frozen inputs also let you explain last month’s number.` },
  { title: "Deliver webhooks reliably", problem: "Your platform must tell 5,000 customers’ servers about events. Some of those servers are slow or down for hours.", solution: t`Design:

- Save the event in the same transaction as the change that caused it. This is the outbox pattern, and it means no event is lost.
- A relay moves events to a queue, and workers send them with a short timeout.
- On failure, retry with growing waits for up to 24 hours, then mark it as failed and tell the customer.

Key decisions:

- One dead server mustn’t slow the others. Limit how many calls each customer can have open, and pause a customer that keeps failing.
- Customers will get some events twice. Give each event an id and say so in the documentation.
- Order isn’t promised. Send a version number so that customers can ignore old news.
- Sign each request so that customers can check it came from you.

Give customers a page with recent deliveries and a “send again” button. It saves your support team a lot of time.

Check target addresses too, so that nobody points one at your internal network.` },
  { title: "Audit log", problem: "A regulated company must record who did what and when, keep it for seven years and prove that it wasn’t changed.", solution: t`Clarify: which actions, who reads it and how quickly must a search answer?

Design:

- Record who, action, target, before and after, time and request id.
- Write the record in the same transaction as the change, then stream it to the log store.
- Keep 90 days in a searchable store, and everything in object storage that is locked against changes.

Key decisions:

- “If the log fails, does the action fail?” For sensitive actions, yes. The shared transaction gives you that.
- To prove that nothing changed, include the previous record’s hash in each record and store a daily hash somewhere else.
- Nobody can edit it, and administrators are logged too.
- Don’t copy personal data in. Store an id and look up the name, so that a deletion request doesn’t clash with seven years of history.

Partition by date. Nearly every question to an audit log starts with “between these two days”.` },
  { title: "Live dashboard of sales", problem: "Managers want sales totals that are at most 10 seconds old. Orders arrive at 2,000 a second, and the main database is already busy.", solution: t`Clarify: must it be exact, or is “nearly right now, exact tonight” fine? That answer changes the design.

Design:

- Read changes from the database log, so that the main database gets no extra queries.
- Send them through a stream such as Kafka.
- A processor keeps totals by minute, shop and product.
- The dashboard reads those totals from a small fast store.

Key decisions:

- Add up by the time of the order, not its arrival. Allow a few minutes for late ones and then correct the total.
- Refunds and edits are events too. Totals must be able to go down.
- Each night, recalculate from the full data and compare. This finds lost events.

Start smaller: a read replica and a query every 10 seconds may be enough, and it’s far less to run. Suggest it first and say what would force you to move on.` },
  { title: "Large file uploads", problem: "Users upload videos of up to 5 GB, often on poor connections. Your web servers must stay responsive.", solution: t`Design:

- The app asks your API for permission to upload. The API checks the user and the size and returns short-lived signed links.
- The file goes straight from the browser to object storage in parts of about 10 MB.
- When all parts are there, storage sends an event that starts the processing.
- Workers scan for viruses and convert the file, and the status goes from uploaded to ready.

Key decisions:

- Your servers never touch the data, so 1,000 uploads don’t slow your pages.
- Parts mean that a lost connection costs 10 MB and not 5 GB.
- Check type and size on the server side as well. The browser can’t be trusted.
- Delete unfinished uploads after a day, because you pay for them.

Serve files from another domain through a CDN, so that an uploaded file can’t run as part of your site.` },
  { title: "Search suggestions", problem: "Show the top five suggestions while someone types. It must feel instant, with 10,000 requests a second.", solution: t`“Instant” means under about 100 ms including the network, so the answer must be ready before it’s asked for.

Design:

- From the search logs, count searches over recent weeks, with newer ones worth more.
- For each start of a word, store the best ten suggestions.
- Keep that table in memory on several servers, split by first letters if it’s too big.
- Rebuild it every hour and swap it in whole.

Key decisions:

- Storing answers for each prefix uses more memory than a tree that is searched each time, but a lookup is one step.
- Let browsers and the CDN keep short prefixes for a few minutes. Most requests never reach you.
- Wait about 100 ms after a key press before asking, and ignore answers that arrive out of order.

Remove offensive and private terms before publishing. Only suggest phrases that many different people searched for.` },
  { title: "Reports for many customers", problem: "You sell a reporting tool to 800 companies. Their data must never mix, and one big customer mustn’t slow the rest.", solution: t`The choice is how much to share:

- A database for each customer: strongest separation, but 800 upgrades.
- A schema for each: in between, and awkward at this number.
- Shared tables with a customer id: cheapest to run, with the greatest risk of a mistake.

A sensible answer: shared tables for most customers, and a separate database for the few who are huge or have legal needs. Hide the difference behind one connection layer.

Key decisions:

- Don’t rely on each query to filter. Use row-level security in the database, set from the signed-in session.
- Partition by customer id and put it first in the indexes.
- Limit running reports for each customer, and run long ones from a queue.
- Cache keys must include the customer id. Forgetting this is a classic leak.

Write a test that signs in as one customer and tries to read another’s data. Run it on every release.` },
  { title: "Move to a new system without downtime", problem: "Replace an old customer database with a new one. It’s used all day, and a wrong switch would be expensive.", solution: t`Go in steps, each of which you can undo.

- Copy: load the history into the new system.
- Follow: stream every new change across, so that both stay equal.
- Compare: check counts and contents all the time, and fix the causes of differences.
- Read: send 1% of reads to the new system, then 10%, then all.
- Write: make the new system the main one, and stream changes back to the old one.
- Retire: after a few quiet weeks, switch the old one off.

Key decisions:

- Don’t let the app write to both places itself. If one write fails, they drift apart. Stream changes from the log instead.
- The stream back to the old system is your way out after the switch.
- Decide the numbers for going ahead and for going back before the day.

Say who decides, and when. Most failed migrations fail on people and timing, not on tools.` },
];
