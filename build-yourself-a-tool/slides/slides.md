---
theme: none
title: Build yourself a tool, fool!
layout: cover
colorSchema: light
fonts:
  provider: none
drawings:
  persist: false
---

# Build yourself a tool, fool!

### Art of Scala | Warsaw, December 3, 2026

#### Jakub Kozłowski, Principal Engineer @ SiriusXM

---
layout: statement
---

# Building complex software is hard

but do you know what's harder?

<v-click>

## Debugging it

</v-click>

---
layout: section
current: 1
---

# The why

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

- Create a playlist: get its ID and the first few items
- Extend it: get the next item, if there is one
- An item is a talk or an ad

Defined in [Smithy IDL 2.1](https://smithy.io)

::right::

```smithy
operation CreatePlaylist {
  output := {
    playlistId: PlaylistId
    items: [PlaylistItem]
  }
}

operation ExtendPlaylist {
  input := {
    playlistId: PlaylistId
  }
  output := {
    item: PlaylistItem
  }
}
```

<!-- Simplified from playlists.smithy: no HTTP bindings, @required, errors or experiments. Check out my past talks about Smithy. -->

---

# Sample rules

- We don't repeat talks or ads
- No back-to-back talks with the same speaker
- At least one in 5 talks with a female speaker!
- ...

---
layout: statement
tone: accent
---

# Demo: the playlist generator

<!-- Show it in action. Mention that it's rule-based. -->

---

# Why don't my own talks show up?

- It's hard to know how the rules behave, even if you know the configuration
- The end-user UI doesn't show that

---

# We hide a lot from our users

We go to great lengths to hide from our users what we're really doing.

Users don't care:

- where your data is stored
- which service has it
- what you did to it before returning a result from your API

They just want to get the experience they're (not) paying for.

---

# APIs are built to satisfy a business need

All the complexity is hidden

- Good: users don't see it
- Bad: we don't see it either

Something happens and we're not sure why, so we reach for tools.

---

# General-purpose tools

Debuggers, println, AI agents: they work on any program, and that's why they're great. But they aren't built to understand your domain.

Example: a debugger on the playlist generator

- Putting a breakpoint in a specific rule is possible...
- ...but what if you're interested in what happens after 50 talks?
- Conditional breakpoints and passing down state? Yeah...

Step-through debuggers weren't meant for this.

<!-- Passing down state: such as the current position. -->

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

---

# The recipe

- Create a richer copy of your API
- Make it stateless if you can: replace impure parts with explicit inputs/outputs
  - Function inputs: random seed, rules from a database, past results
  - Function outputs: logs and other diagnostics
- Build a frontend around the API
  - an editor for inputs
  - a results area for outputs, with expandable execution traces
- Sprinkle magic on top: hover effects, cross-linking, permalinks, diffing

<!-- Might be too dense: consider splitting into API / frontend. -->

---

# One core, two APIs

<TwoApis />

---
layout: split
---

# Preview API

::left::

```smithy
operation Preview {
  input := {
    rules: RuleSet
    seed: Long
    count: Integer
    history: [ItemId]
  }
  output := {
    trace: [GenerationStep]
  }
}

structure GenerationStep {
  item: PlaylistItem
  pickedFrom: Integer
}
```

::right::

<TraceUi :stage="1" />

<!-- Simplified from preview.smithy and trace.smithy. The UI is drawn by hand, with numbers copied from a real run: seed 3, default rules, position 9. -->

---
layout: split
---

# How many rules applied to a step?

::left::

```smithy
structure GenerationStep {
  item: PlaylistItem
  pickedFrom: Integer
  evaluations: [Evaluation] // [!code ++]
}

structure Evaluation { // [!code ++]
  rules: [RuleEvaluation] // [!code ++]
} // [!code ++]
structure RuleEvaluation { // [!code ++]
  rule: Rule // [!code ++]
  outcome: RuleOutcome // [!code ++]
  matchedBefore: Integer // [!code ++]
  matchedAfter: Integer // [!code ++]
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

```smithy
structure RuleEvaluation {
  rule: Rule
  outcome: RuleOutcome
  matchedBefore: Integer
  matchedAfter: Integer
  rejected: [ItemRef] // [!code ++]
  attributes: [ItemAttribute] // [!code ++]
  logs: [String] // [!code ++]
  context: RuleContext // [!code ++]
}
```

::right::

<TraceUi :stage="3" />

<!-- Add logs and metadata. Attributes: what the rule looked at in each talk. Context: details such as the last matching position. -->

---
layout: statement
---

# Keep iterating!

<!-- TODO: full demo? kubuszok time? -->

---
layout: section
current: 3
---

# Tips & tricks

---

# What to use for the frontend?

It depends...

- Might deploy it for easy access? JS
  - Scala.js? Personally I don't: native JS/TS frameworks have better developer experience (hot module reloading etc.) and a wider UI ecosystem
- Staying offline? Your OS's standard language for GUIs (Swift?)

---

# Useful tool: Smithy IDL

What about API clients?

Saves you and your agent from writing and maintaining vast amounts of code on both sides. Helps avoid mistakes/bitrot.

- I've actually had a bespoke Smithy->Swift codegen implemented once or twice...
- For TS: [smithy-ts-codegen](https://github.com/polyvariant/smithy-ts-codegen/) - an unofficial, opinionated codegen for web TS clients (with streaming support too)

---

# Frontend-specific endpoints

Sometimes the frontend needs information the API doesn't expose, e.g. access to the data catalog (in our case, talks).

- Simply add them to the frontend's server/proxy
- This makes deployment a little tougher, as the frontend's no longer just a static set of files to serve
- Read-only endpoints only. Remember this is your production data!

---

# Iterate

- Start small, maybe even just for yourself
- You'll be making a lot of changes and won't like all of them, so checkpoint (commit) often
- Don't even think about deployment until you've validated the ideas

---

# Live updates

- Only allow if the output is deterministic
- Support opt-out
- Debounce if the call is expensive
- Avoid redundant layout changes (example: diff view used to expand on mismatch)

---

# Deployment: go serverless

These tools sit unused most of the time, so you can just run them on AWS Lambda.

Watch out for footguns:

- Some deployments won't support e.g. streaming (ALB over Lambda doesn't, but API Gateway does)
- Responses may be large (1M+) due to complex structures

Plan accordingly.

---

# Legacy rewrites

An underrated use case: the one that prompted this talk was a big rewrite aiming for maximum parity.

We forked the unmaintained legacy app and expanded its API with execution traces, which made diffing possible and worthwhile.

---

# Q: Is this still relevant in the age of agents?

<v-clicks>

- A: Are YOU still relevant?
- Agents can fix your code but they can't understand it for you
- At least build these APIs so that the model can quickly experiment on its own. Make an MCP?

</v-clicks>

---

# Q: I don't want to vibe code a complex user interface

<v-click>

Then don't. You can, and should, apply proper engineering practices, especially once the project matures:

- testing
- CI/CD
- some kind of human review (at least manual testing)

</v-click>

---

# Summary

- APIs hide complexity from users, and from us
- Expose the same logic through a richer API, with explicit inputs and a full trace
- Build a UI that speaks your domain's language
- Start small, keep iterating

<!-- Draft summary: check that these are the points to leave people with. -->

---

# Links

- Slides & code, past talks, YouTube videos: https://linktr.ee/kubukoz
- [Smithy IDL](https://smithy.io)
- [smithy-ts-codegen](https://github.com/polyvariant/smithy-ts-codegen/)
- [Pain-free APIs with Smithy4s](https://speakerdeck.com/kubukoz/pain-free-apis-with-smithy4s) (slides)

---
layout: statement
---

# Thank you!
