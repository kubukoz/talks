---
theme: none
title: Build yourself a tool, fool!
layout: cover
colorSchema: light
transition: fade
fonts:
  provider: none
drawings:
  persist: false
---

# Build yourself a tool, fool!

### Art of Scala | Warsaw, December 3, 2026

#### Jakub Kozłowski, Principal Engineer @ SiriusXM

<img class="qr" src="/linktree-qr.svg" alt="QR code for linktr.ee/kubukoz">

---
layout: statement
---

# Building complex software is hard

but do you know what's harder?

<v-click>

## Debugging it

</v-click>

<!-- So today we'll talk about how to make it easier. -->

---
layout: section
current: 1
---

# The why

<!-- [Time check: about 2 min] -->

---

# First... let's build our application!

<Blocks :blocks="[
  { title: 'Playlist generator', text: 'Rule-based' },
  { title: 'Talks', text: 'From a few recent Scala conferences', images: 'talks' },
  { title: 'Ads', text: 'For Scala libraries', images: 'ads' },
]" />

---
layout: split
---

# Main API

::left::

- <span :class="{ dim: $clicks === 1 }">Create a playlist: get its ID and the first few items</span>
- <span :class="{ dim: $clicks === 0 }">Extend it: attempt to get the next item</span>

Defined in [Smithy IDL 2.1](https://smithy.io)

::right::

```smithy {1-6|8-15}
operation CreatePlaylist {
  output := {
    @required playlistId: PlaylistId
    @required items: [PlaylistItem]
  }
}

operation ExtendPlaylist {
  input := {
    @required playlistId: PlaylistId
  }
  output := {
    item: PlaylistItem
  }
}
```

<!-- Simplified from playlists.smithy: no HTTP bindings, errors or experiments. Check out my past talks about Smithy. -->

---
layout: split
---

# Playlist items

::left::

<ItemCard kind="talk" :class="{ dim: $clicks === 2 }" />
<ItemCard kind="ad" :class="{ dim: $clicks === 1 }" />

::right::

```smithy {1-4|6-10|12-15}
union PlaylistItem {
  talk: Talk
  ad: Ad
}

structure Talk {
  @required title: String
  @required speakers: [Speaker]
  @required thumbnailUrl: String
}

structure Ad {
  @required name: String
  @required logoUrl: String
}
```

<!-- Simplified from playlists.smithy: no other traits, and only the fields visible on the cards. -->

---

# Sample rules

- <tabler-repeat-off /> We don't repeat talks or ads
- <tabler-user-off /> No back-to-back talks with the same speaker
- <tabler-gender-female /> At least one in 5 talks with a female speaker
- <tabler-robot /> Talks about AI exactly 2 positions apart
- <tabler-clock /> Talks take at most 35 minutes
- <tabler-dots />

---
layout: statement
tone: accent
---

# Demo: the playlist generator

<!--
[Time check: about 7 min. Demo: up to 4 min, done by 11 min]

Show it in action. Mention that it's rule-based.
-->

---

# Why don't my own talks show up?

It's hard to know how the rules behave, even if you know the configuration... but the end-user UI doesn't show that.

<PlaylistUi />

<!-- [Time check: about 11 min] -->

---

# We hide a lot from our users

<Iceberg />

<!--
We go to great lengths to hide from our users what we're really doing.

APIs are built to satisfy a business need. All the complexity is hidden: where your data is stored, which service has it, what you did to it before returning a result from your API.

Something happens and we're not sure why, so we reach for tools.
-->

---

# General-purpose tools

They work on any program, so they know nothing about your domain.

```scala
case Rule.AtLeastOneIn(n, predicate, _) =>
  val sameKind = history.filter(kindOf(_) == kind)
  val window = sameKind.takeRight(n - 1) // [!code break]
  // ...
```

<Breakpoints />

<v-click at="4">

Step-through debuggers weren't meant for this.

</v-click>

<!--
Debuggers, println, AI agents: general-purpose tools are great.

The question: why didn't my talk show up in the first 50 positions?

The code is from RuleEngine.scala, shortened. isMine is made up.
-->

---
layout: statement
tone: accent
---

# The alternative

## Build a (G)UI for your specific domain!

---
layout: section
current: 2
---

# The how

<!-- [Time check: about 17 min] -->

---
layout: split
---

# Step 1: a richer, stateless API

::left::

<ul>
<li :class="{ dim: $clicks === 1 }"><tabler-package-import /> Explicit inputs<ul><li>Rules</li><li>Random seed</li><li>Past results</li></ul></li>
<li :class="{ dim: $clicks === 0 }"><tabler-package-export /> Explicit outputs<ul><li>Results</li><li>Log messages</li><li>Other diagnostics</li></ul></li>
</ul>

::right::

```smithy {2-7|8-10}
operation Preview {
  input := {
    @required rules: RuleSet
    @required seed: Long
    @required history: [ItemId]
    // ...
  }
  output := {
    @required trace: [GenerationStep]
  }
}
```

<!--
Create a richer copy of your API. Make it stateless if you can: replace impure parts with explicit inputs and outputs.

Randomization can be controlled by a seed. Rules from a database and past results can be function inputs. Logs and other diagnostics can become function outputs.
-->

---

# One core, two APIs

<TwoApis />

---

# Step 2: a frontend around it

<Wireframe />

<!--
An editor for inputs, and a results area for outputs. The traces go in expandable sections.

Magic: hover effects, cross-linking, permalinks, diffing.
-->

---
layout: split
---

# Start small

::left::

```smithy
structure GenerationStep {
  item: PlaylistItem
  @required pickedFrom: Integer
}
```

::right::

<TraceUi :stage="1" />

<!-- Simplified from trace.smithy. The UI is drawn by hand, with numbers copied from a real run: seed 3, default rules, position 9. -->

---
layout: split
---

# How many rules applied to a step?

::left::

```smithy
structure GenerationStep {
  item: PlaylistItem
  @required pickedFrom: Integer
  @required evaluations: [Evaluation] // [!code ++]
}

structure Evaluation { // [!code ++]
  @required rules: [RuleEvaluation] // [!code ++]
} // [!code ++]
structure RuleEvaluation { // [!code ++]
  @required rule: Rule // [!code ++]
  @required outcome: RuleOutcome // [!code ++]
  @required matchedBefore: Integer // [!code ++]
  @required matchedAfter: Integer // [!code ++]
} // [!code ++]
```

::right::

<TraceUi :stage="2" />

<!-- Add a list. -->

---
layout: split
---

# Why didn't a rule match a talk?

::left::

```smithy {all|6|7|8|9}
structure RuleEvaluation {
  @required rule: Rule
  @required outcome: RuleOutcome
  @required matchedBefore: Integer
  @required matchedAfter: Integer
  @required rejected: [ItemRef] // [!code ++]
  @required attributes: [ItemAttribute] // [!code ++]
  @required logs: [String] // [!code ++]
  @required context: RuleContext // [!code ++]
}
```

<StepCaption :steps="[
  '',
  'Which items the rule filtered out',
  'What the rule looks at in each item. Always the same for that rule',
  'The reasoning, in words',
  'Free-form JSON: the data behind the reasoning, at this step',
]" />

::right::

<TraceUi :stage="3" :focus="['rejected', 'attribute', 'log', 'context'][$clicks - 1]" />

<!-- Add logs and metadata. Attributes: what the rule looked at in each talk. Context: details such as the last matching position. -->

---
layout: statement
tone: accent
---

# Demo: the preview

<!--
[Time check: about 26 min. Demo: up to 8 min, done by 34 min]

Why don't my own talks show up?

1. Open a production playlist in the preview (developer mode, Inspect).
2. Find my talk among the rejected ones, and see which rule did it.
3. Change that rule, and watch the result change.
4. If there's time: the Kubuszok rules.

And keep iterating!
-->

---
layout: section
current: 3
---

# Tips & tricks

<!--
[Time check: about 34 min]

Short on time? Go faster from "Frontend-specific endpoints" to "Legacy rewrites".
-->

---

# What to use for the frontend?

It depends...

<FrontendChoice />

<!--
Want to deploy it, so others can use it? Go with JS. Only running it on your own machine? Build a desktop app, e.g. in Swift or maybe Flutter.

Scala.js? I probably wouldn't: native JS/TS frameworks have better developer experience (hot module reloading etc.) and a wider UI ecosystem. Even icon libraries are Scala-unfriendly.
-->

---

# Useful tool: Smithy IDL

What about API clients?

| Language   | Codegen                                                                      |
| ---------- | ---------------------------------------------------------------------------- |
| Scala      | smithy4s                                                                     |
| TypeScript | [smithy-ts-codegen](https://github.com/polyvariant/smithy-ts-codegen/)       |
| Swift      | [smithy-swift](https://github.com/smithy-lang/smithy-swift) / custom codegen |

<!--
Saves you and your agent from writing and maintaining vast amounts of code on both sides. Helps avoid mistakes/bitrot.

I've actually had a bespoke Smithy-to-Swift codegen implemented once or twice...

smithy-ts-codegen: an unofficial, opinionated codegen for web TS clients (with streaming support too).
-->

---

# Frontend-specific endpoints

For information the API doesn't expose.

<FrontendEndpoints />

<!--
Sometimes the frontend needs information the API doesn't expose, e.g. access to the data catalog (in our case, talks). Simply add the endpoints to the frontend's server/proxy.

This makes deployment a little tougher, as the frontend's no longer just a static set of files to serve.

Read-only endpoints only. Remember this is your production data!
-->

---

# Iterate

<CommitLine />

<!--
Start small, maybe even just for yourself.

You'll be making a lot of changes and won't like all of them, so checkpoint (commit) often.

Don't even think about deployment until you've validated the ideas.
-->

---

# Auto-updating results: yes or no?

<LiveDemo>

- <tabler-equal /> Only if the output is deterministic
- <tabler-toggle-left /> Let people opt out
- <tabler-hourglass /> Debounce expensive calls
- <tabler-layout-off /> Don't make the layout jump

</LiveDemo>

<!--
Drag the slider. It's a toy that runs in the slide, with real talks.

Redundant layout changes, for example: the diff view used to expand on mismatch.
-->

---

# Deployment: go serverless

These tools mostly sit unused, so you can run them serverless to&nbsp;reduce&nbsp;spend.

<IdleUsage />

Watch out for footguns:

- <tabler-plug-connected-x /> Streamed responses
- <tabler-package /> Large responses

<!--
Serverless, e.g. AWS Lambda. Plan accordingly.

Streamed responses: some deployments won't support them. On AWS, ALB over Lambda doesn't, but API Gateway does.

Large responses: 1M+, due to complex structures.
-->

---

# Legacy rewrites

<LegacyDiff />

<!--
An underrated use case: the one that prompted this talk was a big rewrite aiming for maximum parity.

We forked the unmaintained legacy app and expanded its API with execution traces, which made diffing possible and worthwhile.
-->

---

# Q: Is this still relevant in the age of agents?

<div class="chat">

<v-clicks>

- Are YOU still relevant?
- Agents can fix your code but they can't understand it for you
- At least build these APIs so that the model can quickly experiment on its own. Make an MCP?

</v-clicks>

</div>

<!-- [Time check: about 40 min] -->

---

# Q: I don't want to vibe code a complex user interface

<div class="chat">

<v-clicks>

- Then don't.
- You can, and should, apply proper engineering practices: testing, CI/CD, some kind of human review

</v-clicks>

</div>

<!-- Especially once the project matures. Human review: at least manual testing. -->

---

# Summary

- <tabler-eye-off /> APIs hide complexity from users, and from us
- <tabler-binary-tree /> Expose the same logic through a richer API, with a full trace
- <tabler-layout-dashboard /> Build a UI that speaks your domain's language
- <tabler-plant-2 /> Start small, keep iterating, don't overthink it

<!--
Richer API: explicit inputs too.

Draft summary: check that these are the points to leave people with.
-->

---

# Links

<div class="with-qr">
<div class="bullets">

- Slides & code, past talks, YouTube videos: https://linktr.ee/kubukoz
- [Code for this talk](https://github.com/kubukoz/talks/tree/main/build-yourself-a-tool)
- [Smithy IDL](https://smithy.io)
- [smithy-ts-codegen](https://github.com/polyvariant/smithy-ts-codegen/)
- [Pain-free APIs with Smithy4s](https://speakerdeck.com/kubukoz/pain-free-apis-with-smithy4s) (slides)

</div>
<img src="/linktree-qr.svg" alt="QR code for linktr.ee/kubukoz">
</div>

---
layout: statement
---

# Thank you!

<img class="photo" src="/the-goat.jpg" alt="A person pointing up at a sign that says The GOAT">

<!-- [Time check: about 43 min] -->
