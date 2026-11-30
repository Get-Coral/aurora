# Changelog

## Unreleased

### Features

* add real local Capacitor build flow for Android and iOS
* emit a Capacitor-compatible SPA shell at `dist/client/index.html`
* move native runtime browsing flows off server functions for local app usage
* add Android hardware back handling for fullscreen, overlays, and route navigation
* rotate the home spotlight insight card through queue, favorites, and recent-arrival reasons

### Bug Fixes

* make mobile media details use a full-page scrollable sheet instead of a cramped modal
* hide the hero continue-watching side panel on tablet and mobile widths
* add the missing `mobile-web-app-capable` meta tag
* make `pnpm cap:run:android` prefer a valid JDK 21 path on macOS

### CI

* validate Capacitor sync and Android debug assembly in GitHub Actions using Java 21

### Documentation

* document Android back handling, Java 21 requirements, and native Android debug assembly

## [1.18.0](https://github.com/Get-Coral/aurora/compare/v1.17.0...v1.18.0) (2026-11-30)


### Features

* **iptv:** a TV guide that reads and moves well with a remote ([a36bbda](https://github.com/Get-Coral/aurora/commit/a36bbdad6c5ee99e7ad93888405be0a65c7931e2))
* **iptv:** a TV guide that reads and moves well with a remote ([ba8041f](https://github.com/Get-Coral/aurora/commit/ba8041fc7a3b94b6beefeb5feebb6ee3c63392c7))
* **iptv:** favourite channels first in Live TV and the guide ([f363c72](https://github.com/Get-Coral/aurora/commit/f363c72ec4b58f696a6b40760e5aa74eb16bfe44))
* **iptv:** favourite channels first in Live TV and the guide ([9bde319](https://github.com/Get-Coral/aurora/commit/9bde3199b5adac58e7e0637d28d9057ea8e35c7f))
* **iptv:** next episode, online subtitles and skip intro for series ([19ddc77](https://github.com/Get-Coral/aurora/commit/19ddc771d99acb01e9f70fbcdc03ac8a0b65c0d9))
* **iptv:** next episode, online subtitles and skip intro for series ([d8ba4d5](https://github.com/Get-Coral/aurora/commit/d8ba4d5f02bf4d5167d20ae5bd279f2349ec1af6))
* **iptv:** one card per channel, your categories first, your channels on Home ([4f9a733](https://github.com/Get-Coral/aurora/commit/4f9a733d43cdb1698c6b65d6e85e299156c9066c))
* **iptv:** one card per channel, your categories first, your channels on Home ([a2cb7c9](https://github.com/Get-Coral/aurora/commit/a2cb7c997f268cccf6cadc5b2d78f52bae5b01cc))
* **iptv:** recognise versions of the same channel ([d0ddb7a](https://github.com/Get-Coral/aurora/commit/d0ddb7ae16f808fb912cbc417e29ca7fe69346cc))
* **ui:** show an episode's series and next episode in its TV details ([e7ae754](https://github.com/Get-Coral/aurora/commit/e7ae754c4114ccc8150fc2b68461a65d7a22bf6d))


### Bug Fixes

* **home:** keep the hero's place and its title while Home's lists reload ([fad35d5](https://github.com/Get-Coral/aurora/commit/fad35d5a89dac0c01bfa80a71d2abc6914fc5a3d))
* **iptv:** play Dolby-only live channels in the native Android player ([e1b1913](https://github.com/Get-Coral/aurora/commit/e1b1913d84aa1071e6179ab5e7423a758b76c4b6))
* **iptv:** play Dolby-only live channels in the native Android player ([3e2be1e](https://github.com/Get-Coral/aurora/commit/3e2be1e4d689f9fcccb85146a22b288b1d47d0d9))
* **settings:** fold away what isn't set up and put the TV's settings first ([3eccf58](https://github.com/Get-Coral/aurora/commit/3eccf58de635130d3e8043099416ec2874710b30))
* **settings:** mask the IPTV account name in the source summary ([635c79a](https://github.com/Get-Coral/aurora/commit/635c79a39d2acd18c14c9c93c37500c369ccd07e))
* **setup:** let users choose Jellyfin, IPTV, or both ([#150](https://github.com/Get-Coral/aurora/issues/150)) ([1603dc6](https://github.com/Get-Coral/aurora/commit/1603dc63f6f8642005b16938aa2dad845463c04d))
* **tv:** a quieter player and settings for the TV ([f3ffeb6](https://github.com/Get-Coral/aurora/commit/f3ffeb63fcae48850a52bf40865a963a50dc7f3b))
* **tv:** Back from the details returns to the card they were opened from ([5ebe2e1](https://github.com/Get-Coral/aurora/commit/5ebe2e15bfcb165cfb6cef685107802f1de1f189))
* **tv:** details view on screen, episodes with their series ([a7edc84](https://github.com/Get-Coral/aurora/commit/a7edc84b4254942fa33efe8c9aaca62e162da7eb))
* **tv:** focus the page's main control after a cold start or a navigation ([acc9296](https://github.com/Get-Coral/aurora/commit/acc929640745da22655d6b70790f2c064eed327a))
* **tv:** give the details a background of their own ([db24568](https://github.com/Get-Coral/aurora/commit/db24568be19ede4c671f456cccebd4aa77983e5d))
* **tv:** keep focused cards and episodes in the detail view on screen ([e26cb71](https://github.com/Get-Coral/aurora/commit/e26cb7174e9ec6a5c4a5f7e297c60f12129b7bfb))
* **tv:** keep focused controls clear of the screen's bottom edge ([9ae5166](https://github.com/Get-Coral/aurora/commit/9ae516611c3b8b5288fedee784994edc3fed9035))
* **tv:** keep the arrow keys from Android's own focus moves ([03d332a](https://github.com/Get-Coral/aurora/commit/03d332a755560ea7507d8e92e149c552b760a3fc))
* **tv:** keep the focus ring inside rows that scroll ([4d51251](https://github.com/Get-Coral/aurora/commit/4d51251a623a10f43813eb5ab2d5977c1a8e740d))
* **tv:** keep the focus ring inside rows that scroll ([f711a18](https://github.com/Get-Coral/aurora/commit/f711a18263be591f7c242ce3dc069d39e4827e94))
* **tv:** keep the guide's focused row clear of the bottom edge ([97c1b41](https://github.com/Get-Coral/aurora/commit/97c1b412ed2d35b609f6e15ec2528dbad09f9e6d))
* **tv:** keep the Movies and Series hero still while its buttons have focus ([ff4dfcd](https://github.com/Get-Coral/aurora/commit/ff4dfcd80fbed6c9557019b78dab56ac0e38c121))
* **tv:** keep the stand-in when a page is announced twice ([81737ef](https://github.com/Get-Coral/aurora/commit/81737ef0ce1bf531d2afad40932dfa04c6649d74))
* **tv:** land on the results after submitting a search ([7982e2a](https://github.com/Get-Coral/aurora/commit/7982e2a63ad43409aa6f609edb84d8c7200ec092))
* **tv:** leave Aurora with Back from Home, or Exit in the profile menu ([1e84d06](https://github.com/Get-Coral/aurora/commit/1e84d0659d602615a1835a4a95bbadf3f4ed5b0f))
* **tv:** leave Aurora with Back from Home, or Exit in the profile menu ([d3c8011](https://github.com/Get-Coral/aurora/commit/d3c8011c8092225ce0fc7f92400f518bd0082351))
* **tv:** leave Mute and Fullscreen out of the player in TV mode ([3c3952b](https://github.com/Get-Coral/aurora/commit/3c3952b0cec5a9a47d700363a87213c9cb55c4e0))
* **tv:** Left/Right at the end of a row stay put instead of jumping to the header ([92be462](https://github.com/Get-Coral/aurora/commit/92be462215eb758859c6a64bfa218024fb9cd9e9))
* **tv:** remote navigation that stays where you expect ([710ac56](https://github.com/Get-Coral/aurora/commit/710ac5689506b2485fa6b7cee2e0809d90703383))
* **tv:** room for the focus ring in a channel's programme list ([73c2ab9](https://github.com/Get-Coral/aurora/commit/73c2ab9cc64f150f549f1eedf5e4cb0a6aea7310))
* **tv:** start on the menu's current page, and wait for a slow hero ([b740b52](https://github.com/Get-Coral/aurora/commit/b740b5297eebafb0e2257604a07c60a34a4b573e))
* **tv:** Up/Down go to the next row, and Down from the menu to the page ([de91650](https://github.com/Get-Coral/aurora/commit/de916505168766b4fd9dbbae0238e853da2eca4c))
* **ui:** channel initials in the logo's place, a title poster for films without artwork ([bdfa6d6](https://github.com/Get-Coral/aurora/commit/bdfa6d6d58c4693b9b94cd25ba662b42d7adf7dc))
* **ui:** My List in sections per kind, channel names clear of the Live badge ([f436ccd](https://github.com/Get-Coral/aurora/commit/f436ccd132175a8eddf543a42b4a06267e243aa1))


### Performance Improvements

* **tv:** lighter Movies and Series pages, steadier Home, card fallbacks ([85ad25d](https://github.com/Get-Coral/aurora/commit/85ad25d8315d6d4842368b6ebd3b433b27b82517))
* **tv:** render only the rows near the screen, without the actions TV mode hides ([21945f3](https://github.com/Get-Coral/aurora/commit/21945f3eddd43253f96bde41b2497dedbbacc367))

## [1.17.0](https://github.com/Get-Coral/aurora/compare/v1.16.0...v1.17.0) (2026-11-26)


### Features

* **android:** native player on phones too, with FFmpeg audio where the device has no Dolby decoder ([825e764](https://github.com/Get-Coral/aurora/commit/825e764ef14d30d762496e357a0e6a89fac27c8a))
* IPTV films and series under Films and Series, next to Jellyfin's ([c264b29](https://github.com/Get-Coral/aurora/commit/c264b297b37c27cc76bb45d0dd682ddcc28eb719))
* **native-player:** show the title's artwork while the stream loads ([e1ece98](https://github.com/Get-Coral/aurora/commit/e1ece98245daee9650ee25f6134dd58d38141918))
* **native-player:** show the title's artwork while the stream loads ([3df26e9](https://github.com/Get-Coral/aurora/commit/3df26e909aa094698a734accaa6086a790f033e0))
* **tv:** a lighter TV mode that is easier to drive with the remote ([969086f](https://github.com/Get-Coral/aurora/commit/969086f97480cd66a8a91184a04d8e24925c8a7c))
* **tv:** denser TV layout that fits more on screen ([b11f670](https://github.com/Get-Coral/aurora/commit/b11f670b25ed1d8ed9fdf81ae789bf7d03b44970))
* **tv:** give the native IPTV player the web player's look ([954e402](https://github.com/Get-Coral/aurora/commit/954e40288e3a4663731d1d1690b477f21797650a))
* **tv:** lighter TV mode, and IPTV films and series next to Jellyfin's ([dab8ff4](https://github.com/Get-Coral/aurora/commit/dab8ff41e9e8d16f2f0523e2886dd3d43806e475))


### Bug Fixes

* **iptv:** converted streams keep their clock after a seek, and sound in sync from the start ([deb2095](https://github.com/Get-Coral/aurora/commit/deb2095070be550fbb5a013fc9627a7788225ec1))
* **iptv:** Dolby audio and sync for IPTV on Android and in the browser ([c5ee6eb](https://github.com/Get-Coral/aurora/commit/c5ee6eb962c6047e22c9c6e012840a5e6f3a7c83))
* **iptv:** keep the clock after a seek, and sound in sync from the start ([9c138c3](https://github.com/Get-Coral/aurora/commit/9c138c3081abac9b849789bad4d52dde17ace431))
* **iptv:** sound in the browser for Dolby audio, in sync after a seek ([ba103c4](https://github.com/Get-Coral/aurora/commit/ba103c4f02b21c7b231424f8874432f0b63f2a7f))
* **player:** proper artwork while a stream loads, no Android placeholder ([e549039](https://github.com/Get-Coral/aurora/commit/e549039eec806b7fcc97a9079da8624876670225))
* **player:** show a channel's logo small and centered while it loads ([8f4baa2](https://github.com/Get-Coral/aurora/commit/8f4baa205a7406f87b41ea413af08080e4961d7c))
* **player:** show the artwork, not Android's placeholder, while a stream loads ([f9be84c](https://github.com/Get-Coral/aurora/commit/f9be84cb3c661f16739b330f70508efc7409f960))
* **tv:** land on Play when the player's controls arrive after it opens ([3161439](https://github.com/Get-Coral/aurora/commit/316143965a95f128d049daf9c0a8292cb46d6fe1))
* **tv:** land on Play when the player's controls arrive after it opens ([8cfb9a8](https://github.com/Get-Coral/aurora/commit/8cfb9a8cc594aae3de742c848be1c1a8d423d1c6))
* **tv:** play IPTV films and series in a native player on Android TV ([9d771f7](https://github.com/Get-Coral/aurora/commit/9d771f781e371330a94348fff44f5aa11577c83e))

## [1.16.0](https://github.com/Get-Coral/aurora/compare/v1.15.0...v1.16.0) (2026-11-23)


### Features

* IPTV as a full media source, desktop app, and TV remote support ([b0581da](https://github.com/Get-Coral/aurora/commit/b0581dacc71f6c5826d5c2725603bdfa22427e21))
* **player:** preview thumbnails and downloaded range on the progress bar ([17270cd](https://github.com/Get-Coral/aurora/commit/17270cdf9e27239334c8d020589b6a2623c277a8))
* **quest:** run Aurora as a 2D panel app on Meta Quest ([d830c9b](https://github.com/Get-Coral/aurora/commit/d830c9b5b901858e08976105e5b3a27b03f0e1dd))
* **quest:** run Aurora as a 2D panel app on Meta Quest ([fabc13f](https://github.com/Get-Coral/aurora/commit/fabc13fb34188355ba5ed28df8d035eedbbef9ee))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([672aef2](https://github.com/Get-Coral/aurora/commit/672aef295095f702acfbe9a7e203d2fd595d1a0d))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([95eed5a](https://github.com/Get-Coral/aurora/commit/95eed5ad45a6b1f75cfcbbe988e4141fa1da07da))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([2c6d563](https://github.com/Get-Coral/aurora/commit/2c6d563322336504931872f4423cd9ba0d49af1f))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([a4e4124](https://github.com/Get-Coral/aurora/commit/a4e4124ea388228fc05c755a34c3a033ad8939c8))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([36ebb86](https://github.com/Get-Coral/aurora/commit/36ebb86998e6d21cf187706015bbe227a4cd4958))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([c766e72](https://github.com/Get-Coral/aurora/commit/c766e720055dfe38fd26dbcb04d3e7f6ee43ca96))
* **quest:** watch in an immersive theater on Meta Quest, with five environments that react to the film ([6aed026](https://github.com/Get-Coral/aurora/commit/6aed026e08278fe64d9f3af7fc0e58877f1bf599))
* rename the app to Aurora Cinema ([672aef2](https://github.com/Get-Coral/aurora/commit/672aef295095f702acfbe9a7e203d2fd595d1a0d))
* rename the app to Aurora Cinema ([95eed5a](https://github.com/Get-Coral/aurora/commit/95eed5ad45a6b1f75cfcbbe988e4141fa1da07da))
* rename the app to Aurora Cinema ([2c6d563](https://github.com/Get-Coral/aurora/commit/2c6d563322336504931872f4423cd9ba0d49af1f))
* rename the app to Aurora Cinema ([a4e4124](https://github.com/Get-Coral/aurora/commit/a4e4124ea388228fc05c755a34c3a033ad8939c8))
* rename the app to Aurora Cinema ([36ebb86](https://github.com/Get-Coral/aurora/commit/36ebb86998e6d21cf187706015bbe227a4cd4958))
* rename the app to Aurora Cinema ([c766e72](https://github.com/Get-Coral/aurora/commit/c766e720055dfe38fd26dbcb04d3e7f6ee43ca96))
* rename the app to Aurora Cinema ([6aed026](https://github.com/Get-Coral/aurora/commit/6aed026e08278fe64d9f3af7fc0e58877f1bf599))
* tablet and TV Play Store listing, and TV layout fixes ([5ae14ec](https://github.com/Get-Coral/aurora/commit/5ae14ecaa04c257cf66019738df7644b6ea837b0))
* **tv:** home rows that scroll sideways and remember where you were ([73f603c](https://github.com/Get-Coral/aurora/commit/73f603c25d44faf47ebae259dee1d4d23aa5a1d7))
* **tv:** make Aurora usable on Android TV and Google TV with a remote ([b0ac43e](https://github.com/Get-Coral/aurora/commit/b0ac43e2df912363b83cf5e81876fc6ff330a7d7))
* **tv:** make Aurora usable on Android TV and Google TV with a remote ([7817540](https://github.com/Get-Coral/aurora/commit/781754043d1914fd9bd2cd3b0ea2801fdcf4fd44))


### Bug Fixes

* **player:** make the progress bar follow clicks and drags in Safari ([5918b0e](https://github.com/Get-Coral/aurora/commit/5918b0ea657519c25085fd8761df0c7420b03b7c))
* **player:** make the progress bar follow clicks and drags in Safari ([2c013fe](https://github.com/Get-Coral/aurora/commit/2c013fe71fa514d22349cb1148bff60a0a6c2af2))

## [1.15.0](https://github.com/Get-Coral/aurora/compare/v1.14.1...v1.15.0) (2026-10-20)


### Features

* **android:** prepare signed Play Store release builds ([346261f](https://github.com/Get-Coral/aurora/commit/346261f3e914b8c16be52242cca67effa38716ba))
* sign in with a Jellyfin username and password in the native app ([1e7dacf](https://github.com/Get-Coral/aurora/commit/1e7dacf4ef22767df09d02fdbdd997a8330f084a))


### Bug Fixes

* **android:** make usesCleartextTraffic a real manifest attribute ([75b3c52](https://github.com/Get-Coral/aurora/commit/75b3c52df3e1216f2a9ee4ca25f7bf4c26600463))

## [1.14.1](https://github.com/Get-Coral/aurora/compare/v1.14.0...v1.14.1) (2026-09-28)


### Bug Fixes

* point the README pull commands at the image we actually publish ([7d2bacd](https://github.com/Get-Coral/aurora/commit/7d2bacd49497f5cf7b014e4ec27f50de1c9f314f))
* point the README pull commands at the image we actually publish ([c7963ec](https://github.com/Get-Coral/aurora/commit/c7963ec346efb99982855628d15e6b18d470ed67))
* type the root error component against ErrorComponentProps ([94f0021](https://github.com/Get-Coral/aurora/commit/94f002189dbd21bfdafeb11f1213f7d090b49d31))

## [1.14.0](https://github.com/Get-Coral/aurora/compare/v1.13.1...v1.14.0) (2026-09-26)


### Features

* play on a TV with AirPlay and Cast ([cdbf500](https://github.com/Get-Coral/aurora/commit/cdbf500df4e1add52580139b915907ad05dd5483))

## [1.13.1](https://github.com/Get-Coral/aurora/compare/v1.13.0...v1.13.1) (2026-09-26)


### Bug Fixes

* keep HLS playback working on Jellyfin 12 and stop leaking the token ([6f8221d](https://github.com/Get-Coral/aurora/commit/6f8221d28c81cc1009751f645178c92e11940825))
* keep HLS playback working on Jellyfin 12 and stop leaking the token ([3b7dea1](https://github.com/Get-Coral/aurora/commit/3b7dea16e90e4f37027cf3bfd99f5942cd7a9e47))
* make the player's subtitle picker scrollable and filterable ([a95e0bd](https://github.com/Get-Coral/aurora/commit/a95e0bddcdd9c8859771c03297268f991790ba57))
* make the player's subtitle picker scrollable and filterable ([ca686e0](https://github.com/Get-Coral/aurora/commit/ca686e0de24f4eff428ed6517c6bce869996ad59))

## [1.13.0](https://github.com/Get-Coral/aurora/compare/v1.12.0...v1.13.0) (2026-09-26)


### Features

* answer the Coral discovery manifest ([#80](https://github.com/Get-Coral/aurora/issues/80)) ([60e2fef](https://github.com/Get-Coral/aurora/commit/60e2fef4db75e918248d404523da45d6880ffe7d))
* set the Docker Hub categories alongside the description ([#77](https://github.com/Get-Coral/aurora/issues/77)) ([69bb49c](https://github.com/Get-Coral/aurora/commit/69bb49cc5aeaf57d7c3c2ab34ef1b9e1d17f19c4))


### Bug Fixes

* drop the Docker Hub categories payload, which the API ignores ([#78](https://github.com/Get-Coral/aurora/issues/78)) ([ddde69c](https://github.com/Get-Coral/aurora/commit/ddde69cc9077bb0fdfec3d293e718d89d2b0f509))
* require an admin sign-in to administer an open instance ([#79](https://github.com/Get-Coral/aurora/issues/79)) ([8f77c70](https://github.com/Get-Coral/aurora/commit/8f77c7028e72e4e8d951ea94467cbf94b3a7b45d))
* use the namespace route so the Docker Hub sync works with an access token ([#75](https://github.com/Get-Coral/aurora/issues/75)) ([72f8eaa](https://github.com/Get-Coral/aurora/commit/72f8eaa1abaa8b76f24e4bccfef4182757130835))

## [1.12.0](https://github.com/Get-Coral/aurora/compare/v1.11.0...v1.12.0) (2026-09-26)


### Features

* let users set their profile picture ([#58](https://github.com/Get-Coral/aurora/issues/58)) ([4ba2150](https://github.com/Get-Coral/aurora/commit/4ba2150551f855804f6b055059c86a22ab84516f))


### Bug Fixes

* header + search polish on smaller screens ([#53](https://github.com/Get-Coral/aurora/issues/53)) ([0381259](https://github.com/Get-Coral/aurora/commit/0381259749a33b12b1ab5e88cc1307c46fda9060))
* pin pnpm explicitly so release-please cannot break the build ([d3c14ee](https://github.com/Get-Coral/aurora/commit/d3c14ee762aaca494afe92f015bbb432ed938c04))
* pin pnpm explicitly so release-please cannot break the build ([d7f2621](https://github.com/Get-Coral/aurora/commit/d7f2621314ea1374c740a0069ffcd751d7535f08))
* suppress body hydration warning and drop deprecated inputValidator ([#54](https://github.com/Get-Coral/aurora/issues/54)) ([41e3bd3](https://github.com/Get-Coral/aurora/commit/41e3bd3b82ee8f64400ace151a64e0df30f752e8))
* survive SSR stream errors and point links to Get-Coral/aurora ([#56](https://github.com/Get-Coral/aurora/issues/56)) ([9c3faa1](https://github.com/Get-Coral/aurora/commit/9c3faa104083d3a333c51242fd793af8bd17b7f7))

## [1.11.0](https://github.com/Get-Coral/aurora/compare/v1.10.0...v1.11.0) (2026-07-12)


### Features

* adopt the Horizon Beam logo ([331065f](https://github.com/Get-Coral/aurora/commit/331065f90749f58bcc649642efa1cc324bd3a42a))
* adopt the Horizon Beam logo ([e85049e](https://github.com/Get-Coral/aurora/commit/e85049e099ae97e4bbc2160e980cf0b21f42dbda))
* extend Horizon Beam branding to splash, OG, and shell pages ([9087823](https://github.com/Get-Coral/aurora/commit/9087823628d17ec2338839975d9297f86cffa54a))
* hide server-level settings from non-admin users ([2a9dddf](https://github.com/Get-Coral/aurora/commit/2a9dddfb05f3d57802b570950af33efbb8da9156))
* hide server-level settings from non-admin users ([947af9b](https://github.com/Get-Coral/aurora/commit/947af9bd27bbf6d34f34e14163eb49e461183d93))
* run playback and identity under each user's own Jellyfin session ([8a522c0](https://github.com/Get-Coral/aurora/commit/8a522c00b2828efc53eb5fea7968321b1888c036))
* run playback and identity under each user's own Jellyfin session ([f038269](https://github.com/Get-Coral/aurora/commit/f038269b8e98c3f437d7b40b26db6b7ecec91e1a))
* stream and image proxies act as the signed-in user ([843affb](https://github.com/Get-Coral/aurora/commit/843affbbeb4580b472464be158d5fb1574bff574))
* stream and image proxies act as the signed-in user ([47315e6](https://github.com/Get-Coral/aurora/commit/47315e6550f0f7947615d18a8f1eef4b86c0c7e8))
* track Aurora sign-ins for accurate last-login times ([51fda43](https://github.com/Get-Coral/aurora/commit/51fda43cd48716e4a6ed2fb584e1b46d440b3b33))
* track Aurora sign-ins for accurate last-login times ([d3a53b0](https://github.com/Get-Coral/aurora/commit/d3a53b030f62a665ffe6662373e8482580b5e11e))

## [1.10.0](https://github.com/Get-Coral/aurora/compare/v1.9.0...v1.10.0) (2026-07-10)


### Features

* restrict admin functions to Jellyfin administrators ([4a3f45f](https://github.com/Get-Coral/aurora/commit/4a3f45f6c374edb75b1a84eb957510397db2fd29))

## [1.9.0](https://github.com/Get-Coral/aurora/compare/v1.8.2...v1.9.0) (2026-07-10)


### Features

* require sign-in with Jellyfin credentials ([f5952bf](https://github.com/Get-Coral/aurora/commit/f5952bf3acf8fc8f5b2225f8450188f004c32f21))
* require sign-in with Jellyfin credentials ([041be66](https://github.com/Get-Coral/aurora/commit/041be6649b67b583d46f180a0ff9a00900d20520))


### Bug Fixes

* include pnpm-workspace.yaml in Docker install stages ([54d5117](https://github.com/Get-Coral/aurora/commit/54d5117270c6f3af3714f597a4360abdcc41c2cc))

## [1.8.2](https://github.com/Get-Coral/aurora/compare/v1.8.1...v1.8.2) (2026-04-19)


### Bug Fixes

* allow season switching ([26a3487](https://github.com/Get-Coral/aurora/commit/26a34878c70cb807ec033cb5e39a4c453df044bb))

## [1.8.1](https://github.com/Get-Coral/aurora/compare/v1.8.0...v1.8.1) (2026-04-19)


### Bug Fixes

* allow search from every page ([57dc1ee](https://github.com/Get-Coral/aurora/commit/57dc1eef4fbd396c3b4374c1661c8ef8929195bf))

## [1.8.0](https://github.com/Get-Coral/aurora/compare/v1.7.0...v1.8.0) (2026-04-19)


### Features

* add User switching ([c2c7a33](https://github.com/Get-Coral/aurora/commit/c2c7a33e79a16996cbc354eb803f6c22860d1c42))
* allow user switching ([c580308](https://github.com/Get-Coral/aurora/commit/c58030870239860442f53a9de2ac3f1d6b8bea38))
* implement user images and profiles ([3362539](https://github.com/Get-Coral/aurora/commit/33625398c21a27ce2470b201020372f4475fe758))
* update Jellyfin dependency to version 1.6.2 and implement profile management features ([e40a4b5](https://github.com/Get-Coral/aurora/commit/e40a4b528d814e278b6eff5c068e527ef7ccd058))


### Bug Fixes

* remove image upload ([da91bf5](https://github.com/Get-Coral/aurora/commit/da91bf5d60a0ac6262713f605eb856509a4b2348))

## [1.7.0](https://github.com/Get-Coral/aurora/compare/v1.6.0...v1.7.0) (2026-04-15)


### Features

* add quality selector ([98af33f](https://github.com/Get-Coral/aurora/commit/98af33f938a2925d690897e39042a8d2877ac2c9))
* enhance jellyfin stream proxy with path validation and HLS manifest rewriting ([adf4a46](https://github.com/Get-Coral/aurora/commit/adf4a462ef4b0003ebffba1d456747b6f64c54af))


### Bug Fixes

* linting ([5df9c44](https://github.com/Get-Coral/aurora/commit/5df9c447996c903c978bacf27a5cc50fa8ad7a8d))
* make loading faster for Safari / HLS ([a318a0d](https://github.com/Get-Coral/aurora/commit/a318a0d3ea4950527278281388ae5a70c21aac0a))

## [1.6.0](https://github.com/Get-Coral/aurora/compare/v1.5.0...v1.6.0) (2026-04-14)


### Features

* enhance subtitle functionality with RAF sync and offset adjustments ([c72f626](https://github.com/Get-Coral/aurora/commit/c72f626e1a41e6e6bd1a08af6291c862bfb657ad))
* implement jellyfin stream proxy for secure URL handling and playback session management ([2a9d447](https://github.com/Get-Coral/aurora/commit/2a9d44768d87c90043cf68807e0797a7d7b460da))
* improve streaming mode and params + scrubbing behaviour ([9b67e07](https://github.com/Get-Coral/aurora/commit/9b67e07634cf5115990b9eff6332217cb09ee913))


### Bug Fixes

* improve service worker installation by handling individual asset failures ([3ad2fea](https://github.com/Get-Coral/aurora/commit/3ad2feadb9792eb6ce8c5bf2af1557f47f56adcd))

## [1.5.0](https://github.com/Get-Coral/aurora/compare/v1.4.1...v1.5.0) (2026-04-13)


### Features

* cache images ([4a86660](https://github.com/Get-Coral/aurora/commit/4a8666054e05159a417b987b795d91f2768ba7cd))
* implement graceful shutdown and connection management for the server ([a406081](https://github.com/Get-Coral/aurora/commit/a406081e2a4fbcc4336dd2004f63ecbea8c52803))
* proxy images through API ([4c66b85](https://github.com/Get-Coral/aurora/commit/4c66b858569d71fe517b767fd66a46f55eb09c1e))


### Bug Fixes

* remove unnecessary type assertion in jellyfin-image route ([836a8da](https://github.com/Get-Coral/aurora/commit/836a8da540b9de609e763b7e99ce3f4bb3f2defb))
* use global defaults ([261671a](https://github.com/Get-Coral/aurora/commit/261671abe8bea588796a39e41641ce3d48567c04))
* use global defaults ([1208152](https://github.com/Get-Coral/aurora/commit/1208152ac8e5ca59dc2cc04a3c525f287bfb0d73))

## [1.4.1](https://github.com/Get-Coral/aurora/compare/v1.4.0...v1.4.1) (2026-04-12)


### Bug Fixes

* update Docker publish workflow integration ([371fbf2](https://github.com/Get-Coral/aurora/commit/371fbf20aa89fc107d4036767692c7a80e31d49f))
* use @get-coral/jellyfin instead of local ([de1868c](https://github.com/Get-Coral/aurora/commit/de1868c101a5637074a5c5ccfd414bf93a0836ec))
* use @get-coral/jellyfin instead of local ([ecb6da3](https://github.com/Get-Coral/aurora/commit/ecb6da394cef434dbcb85f28cd3f9db7314e9198))

## [1.4.0](https://github.com/ElianCodes/aurora-ui/compare/v1.3.0...v1.4.0) (2026-04-08)


### Features

* add IOS app ([f24dbcb](https://github.com/ElianCodes/aurora-ui/commit/f24dbcb0eb4de65510aeab0e78af937d8bcc7ff5))
* add IOS app ([079838a](https://github.com/ElianCodes/aurora-ui/commit/079838a8d81325de7c6264852dc3fac1782783cf))
* improve player behaviour ([d575362](https://github.com/ElianCodes/aurora-ui/commit/d57536250107ddfe24469eee40098514bee98ef3))
* improve player behaviour ([aebf546](https://github.com/ElianCodes/aurora-ui/commit/aebf546391ec5f8feccbb8230afaecf10731d60a))


### Bug Fixes

* center align footer elements and adjust setup shell styling for better UX ([8e91e9b](https://github.com/ElianCodes/aurora-ui/commit/8e91e9b6919853f222f1bf11668ac112ec32c1d5))
* enhance standalone mode detection for Capacitor ([96aebb4](https://github.com/ElianCodes/aurora-ui/commit/96aebb4a54cc1a318f837c0cff6b013e0354e442))
* improve filtering & genres ([119795a](https://github.com/ElianCodes/aurora-ui/commit/119795a292252e773a035f31e39bf8b10ab5ac18))
* update player bounds ([b428cef](https://github.com/ElianCodes/aurora-ui/commit/b428cefe926393af4c776cc063b0e56b9e69196a))
* update safe header ([bf4b1b8](https://github.com/ElianCodes/aurora-ui/commit/bf4b1b8dbec98bc653691d40fd662ba50e89f0ec))

## [1.3.0](https://github.com/ElianCodes/aurora-ui/compare/v1.2.0...v1.3.0) (2026-04-06)


### Features

* add "open bug report" button ([f0f2179](https://github.com/ElianCodes/aurora-ui/commit/f0f21791cb8ef39db4986fa988b4611a0f0ebbb0))
* add Admin screen ([d18f841](https://github.com/ElianCodes/aurora-ui/commit/d18f841b30d548ad088dbe45cb457a3c507c2563))
* add Service Worker ([3c99f3a](https://github.com/ElianCodes/aurora-ui/commit/3c99f3ab3774a1dadc6fe7bfd7b6cdcfd05c5ccd))
* add user & library manager ([0d10ab1](https://github.com/ElianCodes/aurora-ui/commit/0d10ab16833952a2dc765d865430f1728c148e63))
* allow back-button use in Android devices ([8b1d9af](https://github.com/ElianCodes/aurora-ui/commit/8b1d9af6b707444134e28780ba7d75a30f87360d))
* allow clicks in menu for mobile ([327792d](https://github.com/ElianCodes/aurora-ui/commit/327792d97a245cd4a36034d53d12ad1669e70ec3))
* enable prerendering ([6c14b79](https://github.com/ElianCodes/aurora-ui/commit/6c14b79b550c1c93c47f633d13f25c6fc8c2b69c))
* improve setup system ([cd602b0](https://github.com/ElianCodes/aurora-ui/commit/cd602b06476a12185073ff86d111d0d6e1e8a047))
* improve styling for TV navigation ([e0be1a7](https://github.com/ElianCodes/aurora-ui/commit/e0be1a7b3b887bf0dc8592053aec1c5ebb51bfb8))
* **native:** add local capacitor app runtime ([641157b](https://github.com/ElianCodes/aurora-ui/commit/641157b3f1111e7e3f620caea600ba780cb0556a))
* serve app over http ([adbea48](https://github.com/ElianCodes/aurora-ui/commit/adbea48ae51c7e051ab0713816fa1a11a8b362c3))
* update runtime for admin panel ([7734444](https://github.com/ElianCodes/aurora-ui/commit/7734444abcb6bb8ce29ca169066dfaa6f2c3786b))
* update small cards on homepage ([b17338d](https://github.com/ElianCodes/aurora-ui/commit/b17338d999427950f220937f272c2484e4bcae32))


### Bug Fixes

* disable PWA status header in dev ([c6a8458](https://github.com/ElianCodes/aurora-ui/commit/c6a8458b866ea13ac74070356c11d7d47a8f485b))
* empty spaces in library ([61e1844](https://github.com/ElianCodes/aurora-ui/commit/61e18444b7ed01005ef68b8bf9f28ffd0a2dd021))
* hide header on setup ([c5d367f](https://github.com/ElianCodes/aurora-ui/commit/c5d367f44585f1c48630b3873d53185239f1a87c))
* hide resume now in mobile & tablet devices ([861da41](https://github.com/ElianCodes/aurora-ui/commit/861da41e20229ac7f57a2571cf4b6884712e7078))
* improve behaviour on mobile for movie detail cards ([9990b21](https://github.com/ElianCodes/aurora-ui/commit/9990b2109866c0709f61db2fe7fd405780417722))
* improve header on Mobile ([919263e](https://github.com/ElianCodes/aurora-ui/commit/919263ead2b74004d4fda92dc47f9fe3a5adfe55))
* route not bahaving correctly ([016d5f1](https://github.com/ElianCodes/aurora-ui/commit/016d5f1335f5deb7119d4141c870bb5283ce85d5))
* update styling for mobile ([a765278](https://github.com/ElianCodes/aurora-ui/commit/a765278c8a344a258de3ec0d0a55e40276977023))

## [1.2.0](https://github.com/ElianCodes/aurora-ui/compare/v1.1.0...v1.2.0) (2026-04-05)


### Features

* add ambient mode ([2d5f7cc](https://github.com/ElianCodes/aurora-ui/commit/2d5f7cc9ae3240b5af0259a7d3b6c1fb35071f2c))
* add collection CRUD ([0bc6d74](https://github.com/ElianCodes/aurora-ui/commit/0bc6d740d173a5696c45d365c9ecf8dfafdfe473))
* add history and collections ([201d7f3](https://github.com/ElianCodes/aurora-ui/commit/201d7f3f412fa513577674edba3e4143863795bd))
* add TV mode toggle ([eeb94b2](https://github.com/ElianCodes/aurora-ui/commit/eeb94b2acfeda029b05ced3e1cac2f9d77e08e84))
* add watched status ([fbf844f](https://github.com/ElianCodes/aurora-ui/commit/fbf844f895a10301456eaa691f28a7c95a6f5beb))
* clean up homepage on TV mode ([c88d10f](https://github.com/ElianCodes/aurora-ui/commit/c88d10f968da93d127786acd6a4d665d2f81eb03))
* hide footer on TV mode ([219cab3](https://github.com/ElianCodes/aurora-ui/commit/219cab32bfb2722159a972daba57ac85a25a4b9e))
* improve TV mode ([6df90ac](https://github.com/ElianCodes/aurora-ui/commit/6df90acdff22f54a7fc8c5c3d190553e49e3b49b))
* make new render route for TVMode ([dfd945f](https://github.com/ElianCodes/aurora-ui/commit/dfd945f2ed1015648b0d03982e42cb07ec87359c))
* update collection UI ([9f6ad8a](https://github.com/ElianCodes/aurora-ui/commit/9f6ad8a8a02a8f8626e996eafed3dc48bcbabf70))
* update Episode selector UI ([5bc600b](https://github.com/ElianCodes/aurora-ui/commit/5bc600bcfc99773d858acce9b2d383be95c85524))


### Bug Fixes

* make selects better ([c6339d7](https://github.com/ElianCodes/aurora-ui/commit/c6339d725bb67186a483a1a9f537656640a9ed11))
* make text smooth transition ([3500946](https://github.com/ElianCodes/aurora-ui/commit/3500946d11d8a94bda36337788322665eb539ebf))
* make the ambient mode more ease in ([37a859c](https://github.com/ElianCodes/aurora-ui/commit/37a859cb45e1bfac5187ba1837a7171942ecc5f4))
* update animation style ([db05789](https://github.com/ElianCodes/aurora-ui/commit/db05789ed43b82f23d31602bb492c3741adb3829))
* update styling for non-tv mode ([7fb0e5f](https://github.com/ElianCodes/aurora-ui/commit/7fb0e5ff5ea27333de061d55cbd6c0d5df16f835))
* update watch state on modal close ([3f08d54](https://github.com/ElianCodes/aurora-ui/commit/3f08d54d47d9915237e20e4b60233a24c5d2acd4))

## [1.1.0](https://github.com/ElianCodes/aurora-ui/compare/v1.0.0...v1.1.0) (2026-04-05)


### Features

* add settings page ([0c4e7ae](https://github.com/ElianCodes/aurora-ui/commit/0c4e7aeb48896d3fb43a6f42c8845c03ac6cc2ca))
* add subtitle support ([b1a2484](https://github.com/ElianCodes/aurora-ui/commit/b1a2484ea87f4ee4334088c8ef88b1741eff5b0e))
* allow subtitles from opensubtitles ([b8a89bd](https://github.com/ElianCodes/aurora-ui/commit/b8a89bd10cf980d972fea7f448117f5b9873e1a3))
* do inifinite scrolling instead of pages ([a3276fd](https://github.com/ElianCodes/aurora-ui/commit/a3276fd69e065df48b2692cc4cb937c6309f2195))
* update Player UI ([eaac5c9](https://github.com/ElianCodes/aurora-ui/commit/eaac5c9a7c30892956b669e134f8e157ebe6e6f6))
* use Username in header ([3717a35](https://github.com/ElianCodes/aurora-ui/commit/3717a352d41ccceae9cedd4b8c66712361153da0))


### Bug Fixes

* add next episode button ([e370f83](https://github.com/ElianCodes/aurora-ui/commit/e370f8317e490aa13148920bfa03363f8108decf))
* allow old codex ([222c68e](https://github.com/ElianCodes/aurora-ui/commit/222c68ee5a714cdedec0e989c0dbfc120448c42a))
* correct episodes on shows ([51fcae6](https://github.com/ElianCodes/aurora-ui/commit/51fcae65bcb3d21a7782afdd75e73485620374ac))
* disable autoplay ([ca11a1c](https://github.com/ElianCodes/aurora-ui/commit/ca11a1ca4b478ed6b0f26f27448f19c96703b592))
* seed duration in progress bar ([514c75f](https://github.com/ElianCodes/aurora-ui/commit/514c75f5c8117688f651aa0cefc4530a0b001640))
* stop scrolling body when modal is open ([c4aaf19](https://github.com/ElianCodes/aurora-ui/commit/c4aaf196372020f9a931fa8eada4b85029ce6765))
* update buttons ([470d3a9](https://github.com/ElianCodes/aurora-ui/commit/470d3a9b4a41079c41f6d4f394b961e659059bcd))

## 1.0.0 (2026-04-05)


### Features

* add "My List" ([9059245](https://github.com/ElianCodes/aurora-ui/commit/9059245ba8af7011828b491caa79899487e6e899))
* add details tab ([c4a15b9](https://github.com/ElianCodes/aurora-ui/commit/c4a15b9ce3d63fe5b5a4e4c89d7cc575558774c4))
* add directional sorter ([8650310](https://github.com/ElianCodes/aurora-ui/commit/865031045e88f149be23e856777fc7bf5363cf80))
* add Docker ([e7b5380](https://github.com/ElianCodes/aurora-ui/commit/e7b53807a8697f5a363b9ce39954d302e4424f63))
* add error pages ([fa40956](https://github.com/ElianCodes/aurora-ui/commit/fa4095692e1e18d8675ff2ecb27fa92bcdbc521e))
* add movie & series tabs ([f3bf8b7](https://github.com/ElianCodes/aurora-ui/commit/f3bf8b751cd3ef33534377209deba78463480e6c))
* add new local first workflow ([7a0fdba](https://github.com/ElianCodes/aurora-ui/commit/7a0fdba922ebd045aa1891b51203b3d28f6abe60))
* add prefetch to media rendering ([3a1ab91](https://github.com/ElianCodes/aurora-ui/commit/3a1ab9105639a402044d0a97972c718cbc3b1b9e))
* add prototype ([4edfe48](https://github.com/ElianCodes/aurora-ui/commit/4edfe4817c075b024ee19acb74a3aa2560fc0036))
* add release please ([bc371a1](https://github.com/ElianCodes/aurora-ui/commit/bc371a1820147faeee50778822ee2891a60cc6c0))
* implement i18n system ([c066b7d](https://github.com/ElianCodes/aurora-ui/commit/c066b7d9dcd9201d67499c11fb8b6ff6e49ffc36))
* improve i18n system ([1a043ca](https://github.com/ElianCodes/aurora-ui/commit/1a043ca83a0061916713c7b1f2664b4826c45cc4))
* sync playback sessions ([7a43e2c](https://github.com/ElianCodes/aurora-ui/commit/7a43e2c8affbfc2cfbc5e79dc1ee5c4c717932a0))
* update datafetching ([7ff5603](https://github.com/ElianCodes/aurora-ui/commit/7ff5603e516905be6c887a1abd95daa2c564a909))
* update footer and homepage ([6f4c391](https://github.com/ElianCodes/aurora-ui/commit/6f4c39173d57a02390b96aee027700ffc59ada29))


### Bug Fixes

* add package name & update packages ([2bd582f](https://github.com/ElianCodes/aurora-ui/commit/2bd582f855dbc3d111f59280ac16afb98b1d79c5))
* make genre buttons work ([4a8c54e](https://github.com/ElianCodes/aurora-ui/commit/4a8c54eb00f20f6051f94a1a7f5aa067f18e6742))
* update padding on card-copy ([5c90f28](https://github.com/ElianCodes/aurora-ui/commit/5c90f285573d1092f00688554b5153442944bcf5))
* update server ([58338e4](https://github.com/ElianCodes/aurora-ui/commit/58338e4eb942ab97daf9445c8af641e31913396a))
* wrap buttons ([aeb2308](https://github.com/ElianCodes/aurora-ui/commit/aeb23081fc844a77b6e3f57843695de5a71f18f2))
