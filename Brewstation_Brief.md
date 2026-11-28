# Brew Station Project Brief

Nov 27, 2026 · @Timothy J Cooke

## Overview

Build Joel a custom brewing station as a group gift from his kids for Christmas 2027, starting with the app. The station will hold his recipes, walk him through brew day, run timers and track two fermenters.

**Success:** Joel can add a recipe and run a full brew day from it without help, even if the internet is down.

## The brewer and his barn

- **Beers:** all kinds, mainly IPAs, lagers, ales, stouts and porters
- **Methods:** extract (malt syrup) and all-grain
- **Recipes today:** on paper or in his head
- **Fermenters:** FastFerment plastic conicals, two running at once
- **Space:** a converted red horse barn with a central kitchen and brewing area, and tables in the stalls
- **At the barn:** power, a handy ledge for the station, winter heat, and likely Wi-Fi from the house next door
- **Personal touches:** vintage wood suits the barn, and he is a big John Deere fan
- **Existing devices:** the household has an iPad

## Roadmap

Proposed dates. Each phase ends when its test passes.

1. **App version 1** by Mar 31, 2027. Test: a full pretend brew day on a laptop.
2. **Get his kids on board** by Apr 30, 2027. Test: demo the app and agree on shares.
3. **Raspberry Pi, screen and phone upload** by Jul 31, 2027. Test: upload a recipe from a phone.
4. **Wood case and controls** by Sep 15, 2027. Test: it sits securely on a ledge and the buttons work.
5. **Temperature probe and two fermentation sensors** by Oct 15, 2027. Test: both sensors report separately.
6. **Dress rehearsal and feature freeze** by Nov 15, 2027. Test: a full brew day offline, plus a one-page how-to.
7. **Give the gift** on Dec 25, 2027.

## Version 1: the app

Version 1 is the minimum viable product (MVP): recipes, brew day steps and timers. The right column lists the acceptance criteria, the tests that show a feature is finished.

| Feature | Done when |
| --- | --- |
| Recipe box | I can add, edit and delete a recipe, and it survives closing the app |
| Two recipe types | An extract and an all-grain recipe each show the correct steps |
| Offline library | I can browse with no internet and filter by IPA, lager, ale, stout or porter |
| Brew day mode | One step per screen, large Next and Back buttons, resumes where it stopped |
| Timers | Start from a step, sound an alarm, flag hop additions and stay accurate after interruptions |
| Backup | I can export all recipes to a file and import it on another device |
| Look | Readable at arm's length, with a deep green and yellow theme |

**Not in version 1:** phone upload, sensors, logbook, calculators and the "On Tap" board.

**Out of scope for the whole project:** controlling burners or pumps.

## Technical requirements

- **App type:** offline-first progressive web app (PWA)
- **Runs on:** laptop browser and iPad Safari now, Raspberry Pi in kiosk mode (full screen at startup) later
- **Data layer:** keep storage separate from the screens, so it can move to the Pi
- **Recipe format:** JSON, with BeerXML import as a stretch goal
- **Recipe fields:** name, style, type, batch size, ingredients with amounts and timing, steps with optional timer and target temperature, fermentation plan, notes
- **Units:** US gallons, °F, pounds and ounces, converting metric library recipes
- **Library:** start with [DIY Dog data](https://github.com/samjbmason/punkapi) (325 BrewDog recipes) and find extract recipes separately
- **Timers:** calculate from the device clock
- **Screen:** use a wake lock during brew day (iPadOS 18.4 or later for home screen apps)
- **Sound:** enable alarms with a tap, then test volume and mute
- **Hosting:** GitHub Pages; keep Joel's own recipes out of the public code

## The brew station

### Added features

- **Phone upload:** scan a QR code, then type or upload a recipe over Wi-Fi
- **Strike water alert:** chime when water reaches the temperature for adding grain
- **Fermentation dashboard:** gravity, temperature and estimated alcohol for both fermenters
- **Brew logbook:** notes, ratings and "brew this again"
- **Calculators:** batch scaling, water temperature and bottling sugar
- **"On Tap" board:** what's pouring, for guests at the stall tables

### Design direction

- Reclaimed barn wood, ideally a spare board from his own barn
- Black iron or aged brass hardware
- Deep green screen with yellow text and buttons
- A big yellow "Next" button and a green knob
- An officially licensed John Deere emblem or die-cast model, not an AI-drawn logo
- A wood-burned nameplate, such as "Joel's Brew Barn"
- Splash protection for the screen and electronics

## Budget and group gift

Plan to raise about **$850**: the high parts estimate of $734 plus a 15% cushion. Prices exclude shipping and any tax, as of Nov 27, 2026.

| Part | Cost (USD) | Price basis |
| --- | --- | --- |
| Two Tilt sensors, different colors | $270 | [$135 each](https://www.northernbrewer.com/products/tilt-wireless-hydrometer-and-thermometer-blue) |
| Raspberry Pi 5, 4GB | $110 | [list price](https://www.phoronix.com/news/Raspberry-Pi-5-2GB-Price-77.50) |
| 10.1-inch touchscreen | $84 | [maker's listing](https://www.waveshare.com/product/luckfox.htm?mode=list&p=5), recheck before buying |
| Wood enclosure and hardware | $40–80 | estimate |
| Power supply, cooler, memory card | $32–45 | estimate |
| Tractor touches | $20–50 | estimate |
| Temperature probe and sleeve | $15–35 | estimate |
| Speaker | $15–30 | estimate |
| Buttons and knob | $15–30 | estimate |
| **Total** | **$601–734** |  |

| Number of contributors | Share of $850, rounded up |
| --- | --- |
| 2 | $425 |
| 3 | $284 |
| 4 | $213 |
| 5 | $170 |

## Risks and open questions

| Risk | Plan |
| --- | --- |
| Part prices rise | Keep the 15% cushion and recheck prices before collecting money |
| The surprise gets out | Test on a laptop or a borrowed iPad, and test sensors in water at home |
| Splashes and steam | Enclose electronics and use a protected (GFCI) outlet |
| The project grows too big | Finish version 1 first and freeze features at the dress rehearsal |
| Sensor readings drift | Compare with a glass hydrometer |
| He needs help later | Include backups and a one-page how-to |

**Open questions**

- [ ] How many of his kids will contribute?
- [ ] What size are the FastFerments, and what batch size does he usually brew?
- [ ] Does a Tilt fit easily through the fermenter lid?
- [ ] How big is the ledge, and where is the nearest outlet?
- [ ] How strong is the Wi-Fi at the ledge?
- [ ] Does he already use a brewing app or own a sensor?
- [ ] Who can collect his unwritten recipes without spoiling the surprise?

## Starter prompt for Claude Code

Export this doc as Markdown, save it as `BRIEF.md` in an empty project folder, switch to Plan mode and paste:

```text
I'm a complete beginner at coding. Read BRIEF.md and plan Version 1 only.

Before writing any code:
1. Ask me about anything unclear or missing.
2. Describe each screen and the recipe data format in plain language.
3. Break the work into small steps, each with a test I can run in my browser.
4. Give me step-by-step terminal instructions when I need to run something.

Explain each new technical term once. Keep later features possible, but don't build them yet.
```
