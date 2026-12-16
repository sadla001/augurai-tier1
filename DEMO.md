# AUGURAI · five-minute owner demo

Before the meeting, run `npm run demo` from the project root. Wait for **Ready**,
open [the demo](http://127.0.0.1:3001) and press **Owner → Sign in**.
Use the default date (yesterday in India). Check for three alerts.
If another demo is running, use `DEMO_PORT=3002 npm run demo` and open
[port 3002](http://127.0.0.1:3002) in a private window.
This demo uses its own temporary database. Stop it with Ctrl+C and run the
command again for a clean rehearsal. No need to reset `prisma/dev.db`.

## 0:00–0:45 · Morning digest

**Click:** Start on **Morning digest**. Point to **Needs attention**,
then **Farm totals** and the three shed cards.

**Say:** “Which shed would you visit first? Yesterday we collected 19,831 eggs
and lost 15 birds. Production is 87.7% across the farm. Sheds A and C look
normal. Shed B is the one I’d check first.”

## 0:45–2:00 · Check Shed B

**Click:** Point to Shed B’s baseline comparison. Open **Shed B → 7 days**.
Compare **Mortality (birds/day)** with **Feed per bird**. Drag across the charts to see individual days. Scroll to
**Bird ledger**. Return via **Morning digest → Alerts**. On the Shed B
alert, enter `Supervisor asked to check birds and drinkers` and click
**Acknowledge → History**.

**Say:** “We lost nine birds here yesterday, compared with about three a day
over the previous week. Feed per bird fell almost 13%, and water use fell
nearly 12%. That combination is a reason to inspect the birds today and
consider calling the vet. It doesn’t tell us the cause. Here’s who followed
up and when.”

Acknowledgement removes the task from Active. It does not change yesterday’s
numbers or turn the shed green.

## 2:00–3:00 · Check maize

**Click:** **Active → Review feed** on the maize alert. Scroll to **Feed Items**.
Show **Maize**, 18,000 kg and 6.4 days. In **Record Receipt**, select
**Maize (kg)**, leave today’s date, enter `Agro Traders` as supplier and
`30000` as **Qty (kg)**. Leave vehicle and cost blank. Click **Record Receipt**,
then scroll back to Maize.

**Say:** “At recent farm usage, we have less than a week of cover. Let’s
record a delivery we actually received. We now have 48,000 kg, about 17.1 days.
The stock alert clears automatically.” Cover is an estimate based on
farm-wide usage, not a measured ingredient breakdown.

## 3:00–4:30 · Price a dispatch and record a partial payment

**Click:** **Sales**. Show **Pending Price Locks → Delhi Egg Traders**.
Click **Set Price**, type `5.50` in **Rate/egg ₹**, and pause at `79805.00`
in **Lump sum ₹**. Click **Lock**.

**Say:** “These 14,510 eggs left three days ago. The 210 damaged eggs aren’t
billable. Until we agreed a price, the dispatch didn’t inflate what buyers
owe us. We can start with either the rate or the agreed total. At ₹5.50,
that’s ₹79,805. Outstanding just went from ₹1,40,166 to ₹2,19,971.”

**Click:** Under **Parties & Outstanding**, select **Delhi Egg Traders**,
choose the **14510 eggs** sale, enter `10000` in **Amount ₹**, choose
**BANK**, then **Record Payment**.

**Say:** “After this ₹10,000 payment, the farm is owed ₹2,09,971. I can
see the balance by buyer before I make collection calls.”

## 4:30–5:00 · Close the loop

**Click:** **Reports → Weekly → Show report** (on a phone, find **Reports** under **More**). Point to **Daily reports CSV**
and **Sales CSV**. Return to **Morning digest → Alerts → History**.

**Say:** “The supervisor records the shed numbers without seeing any money.
You see what needs action and can export the records for your accountant.
Of the three decisions we just made, which one takes you the longest today?”

## Rehearsal checks

- Yesterday: 7,120 + 8,227 + 4,484 = 19,831 eggs. Opening 22,632 − 15 deaths
  = 22,617 closing. Production = 87.68%; mortality = 0.07%; 2,647 kg feed
  gives 117.036 g per closing bird.
- Shed B: 9 deaths vs 22 ÷ 7 = 3.143. Feed per bird = 1,030,000 ÷ 9,417 =
  109.377 g vs a 125.499 g daily baseline (−12.85%). Water is down 11.70%.
- Maize: 18,000 ÷ 2,805 kg/day = 6.4 days. A 30,000 kg receipt brings it
  above 14 days. A 10,000 kg receipt alone would leave an amber warning.
