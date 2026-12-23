+++
title = "Take the Training Wheels Off"
description = "Story maps, estimates and standups were built as training wheels. How to tell when your team is ready to drop the ritual and keep the habit."
slug = "take-the-training-wheels-off"
date = 2026-12-23T12:00:00+01:00
draft = false
tags = ["article", "product management", "agile", "engineering leadership", "teams"]
categories = ["Human Systems"]
layout = "blog"
images = ["/images/blog/take-the-training-wheels-off.jpg"]
featuredImage = "/images/blog/take-the-training-wheels-off.jpg"
# Set to true to create a Resend draft broadcast for this post. It is not sent automatically: review and send it by hand in Resend.
newsletter = true
+++

Most of the frameworks we use in product teams were designed as training wheels. They help you balance while you learn, and then you are supposed to take them off. The problem is that almost nobody does.

Training wheels are not the point. Balance is. Product frameworks work the same way: user story templates, story maps, estimation sessions, standups. Each one exists to force a habit the team does not have yet. Once the habit is there, the ritual is just overhead.

This article has two halves. First, the wake-up call: some of the people who built these tools said so themselves. Second, the playbook: how to tell your team is ready, and how to take the wheels off without falling over. At the end there is a note for each side of the conversation: leaders who want their teams to work more effectively, and team members who suspect a ritual is no longer adding value.

## The people who built them told us

Jeff Patton wrote *User Story Mapping*, one of the most influential books in product. In December 2026 he went on [Lenny's Podcast](https://www.lennysnewsletter.com/p/a-grounding-conversation-on-what) and argued that teams should stop using the "As a user, I want…" story format. The man who wrote the book on story mapping, telling us to drop the template.

That is not a contradiction. The template was always scaffolding. It nudged teams to name a user and a reason before jumping to a feature. If your team already does that in conversation, the template adds nothing but typing.

He is not the only one:

- **Estimates.** Ron Jeffries, one of the founders of Extreme Programming, [wrote in 2019](https://ronjeffries.com/articles/019-01ff/story-points/Index.html): "I like to say that I may have invented story points, and if I did, I'm sorry now." (Further down he admits he's only "a little sorry".) His advice on story estimates: "If they're not providing great value to your team or company, I'd advise dropping them on the grounds that they are waste."
- **Standups.** What did I do yesterday, what will I do today, what's in my way? Ken Schwaber and Jeff Sutherland, the creators of Scrum, [took those three questions out of the Scrum Guide in 2020](https://scrumguides.org/revisions.html). The daily meeting is still there, but how to run it is now up to the team.
- **The whole package.** Andy Hunt, one of the 17 authors of the Agile Manifesto, [explained in 2015](https://toolshed.com/2015/05/the-failure-of-agile.html) why the rules exist in the first place: beginners need simple ones to be effective. The trouble is what happened next: "agile methods themselves have not been agile."

Patton's book makes the point that shared documents are not shared understanding, and compares a story map to a vacation photo: the value is in what you remember when you look at it, not in the picture itself. The artifact was never the goal. The conversation was.

## User story mapping

A story map trains a team to see the whole journey before slicing it. It stops you from building one feature at a time and ending up with a product that never hangs together. That is a real skill, and most teams do not have it on day one.

Then the map becomes a deliverable. It lives in Miro, someone owns it, people "update the map" after the decisions are already made. The wall of sticky notes turns into documentation, which is exactly what it was meant to replace.

**You are ready to take the wheels off when** the team naturally talks about the end-to-end journey and the thinnest useful slice, without the map in the room. Keep mapping for new products and big unknowns. Stop maintaining maps nobody opens.

## Estimations

Estimating trains two things: it surfaces hidden complexity, and it teaches a team what "big" and "small" feel like. Planning poker is useful precisely because the disagreement starts a conversation.

Once a team has that sense, the numbers stop carrying information. Teams that slice work small end up with items that are roughly the same size, and counting them forecasts as well as summing points. The estimation meeting stays anyway, out of habit or because a dashboard expects a number.

**You are ready to take the wheels off when** your estimates never change the plan. If nobody re-scopes, re-orders or splits work because of an estimate, keep the conversation about complexity and drop the number. Slice small, count, and move on.

## Rituals: standups, retros and friends

The daily standup trains a team to share blockers early instead of sitting on them. Retros train a team to reflect and adjust. Both make sense when people are new to each other or new to working in short cycles.

Then the standup becomes a round of status updates for the manager, and the retro produces the same three action items every two weeks. Nobody can say why the meeting exists, only that it always has.

**You are ready to take the wheels off when** blockers already surface in chat or pull requests the moment they appear, and improvements happen as soon as someone notices a problem. Then the standup can shrink, go async, or disappear.

My take on retros: do them when they are relevant, not as a routine that doesn't change anything.

## How to take the wheels off

Dropping a framework is not the same as dropping the habit it built. Do it on purpose, one practice at a time.

1. **Name the habit.** For each practice, write one sentence: "We do this so that…". If nobody can finish the sentence, that is your first candidate.
2. **Check whether the habit exists without the ritual.** Look at what happens on a normal day. Do blockers surface on their own? Do people argue about slices without a map?
3. **Run an experiment, not a revolution.** Skip the ritual for two or three cycles. Agree up front what would make you bring it back.
4. **Keep the habit visible.** Replace the ceremony with the lightest thing that keeps the behaviour: a channel, a question in code review, a quick sketch.
5. **Put the wheels back when you need them.** New team members, a new product or a messy quarter are all good reasons to bring a framework back for a while. That is not failure. That is using the tool as intended.

## If you lead the team

The tempting move is to decide for the team: "we're dropping estimates" or "standups are now async". That just swaps one imposed ritual for another. The team never builds the habit, so it falls apart the first time things get messy.

Your job is to judge whether the team is mature enough, then hand them the question.

**Signs the team is ready:**

- People can explain why each practice exists, in their own words.
- They already bend the rules sensibly, like skipping a standup when nothing changed, without asking permission.
- Problems surface early without anyone chasing them.
- People disagree openly in meetings, not afterwards in private.
- Delivery is predictable enough that surprises are rare.

**Signs it is too early:**

- Rituals are followed to the letter, yet you are still surprised at the end of every cycle.
- Nobody can say what a meeting is for.
- Dropping the ritual is your idea, not theirs.

When the team is ready, set the outcome and the guardrails, not the process. Something like: "I need to know about risks a week before they hit, and I need a rough forecast for the quarter. How you get there is up to you." Then let them design it, and check the outcome, not the ceremony.

## If you are on the team

Saying "this meeting is a waste of time" rarely works. It sounds like a complaint, and it puts the leader in the position of defending the ritual.

Frame it around the habit instead. A good shape for the conversation:

1. **Name the purpose.** "Our estimation session is meant to surface complexity and help us plan."
2. **Show the habit already exists.** "We already catch complexity when we slice tickets, and the estimates haven't changed a plan in months."
3. **Propose the lighter version.** "What if we only discuss items that feel big, and forecast by counting?"
4. **Offer a measure and a time box.** "Let's try it for three sprints. If the forecast gets worse, we bring estimates back."
5. **Own the result.** Put the new agreement in writing, and bring it up again at the end of the experiment.

This turns a complaint into a proposal the team owns. It also gives your leader what they actually care about: confidence that the habit survives without the ritual.

The end state is the same from both sides: a short working agreement the team wrote themselves, that says what they do, why, and when they will revisit it.

## Ride the bike

Frameworks are not a religion. They are scaffolding, and good scaffolding is meant to come down. The best teams I have worked with treat every practice as temporary: they know why it is there, and they notice when it stops earning its place.

So pick one ritual this week and ask the question: what habit was this supposed to build, and do we have it yet? If the answer is yes, take the wheels off.

## Sources

- [A grounding conversation on what AI is not changing | Jeff Patton](https://www.lennysnewsletter.com/p/a-grounding-conversation-on-what), Lenny's Podcast, 13 December 2026
- Jeff Patton, *User Story Mapping: Discover the Whole Story, Build the Right Product*, O'Reilly, 2014
- Ron Jeffries, [Story Points Revisited](https://ronjeffries.com/articles/019-01ff/story-points/Index.html), 23 May 2019
- Ken Schwaber and Jeff Sutherland, [Scrum Guide revisions](https://scrumguides.org/revisions.html), changes between the 2017 and 2020 versions
- Andy Hunt, [The Failure of Agile](https://toolshed.com/2015/05/the-failure-of-agile.html), 2015
