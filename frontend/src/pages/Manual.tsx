/*
* Intro: Welcome, project description, basic outlines of features:   play games, start lobbies, create custom decks, classrooms dashboards split into advanced and normal, etc.
* Still under dev:   Live games (in play now), deck editor page - everything else should work
* 
* AUTH: Sign in process [signin, reset password, continue with google or guest - guest jsut temp, no password etc. for one time use]
* Sign up:  create accout, verify account, select avatar, etc
* 
* WEBSITE NAVIGATION: switching between dashboards, pop down profile module
* 
* CREATING AND MANAGING LOBBIES    game modes (arena, private), settings and their purposes, template loading, deck loading, classroom attaching (start game by selecting in classroom manager, then start)
* players joining lobbies, leaving lobbies, lobbies on finish, lobby states (waiting, in progress, podium)
* 
* Gampeplay: how gaem works, chosing a card, asking questions, asnwering them, moderation system, penalties, end game screen, flipping cards
* 
* DASHBOARDS: advanced and normal, pages on each and their purpose and functionalities
* 
* Stats (under development) - class classes overview (adv dash page) and classroom specific view
* 
* Trouble shooting and FAQ
* 
* LOADING IMAGES: example:   put them in /Images/Manual
          <img
            src="/Images/Manual/test.png"
            alt=""
            className="h-full"      //Tailwind postcss on image
          />
*/
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

type Section = { id: string; label: string };

export default function UserManual() {
  const navigate = useNavigate();
  const [activeId, setActiveId] = useState<string>("introduction");

  const sections = useMemo<Section[]>(
    () => [
      { id: "introduction", label: "Introduction" },
      { id: "auth", label: "Authentication" },
      { id: "navigation", label: "Navigation & Dashboards" },
      { id: "dashboards", label: "Deck Creation" },
      { id: "lobbies", label: "Creating & Managing Lobbies" },
      { id: "gameplay", label: "Gameplay Guide" },
    ],
    []
  );

  const leftCount = Math.min(5, sections.length);
  const left = sections.slice(0, leftCount);
  const right = sections.slice(leftCount);

  const goTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries: IntersectionObserverEntry[]) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActiveId(visible.target.id);
      },
      { rootMargin: "-25% 0px -65% 0px", threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    sections.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [sections]);

  return (
    <div className="min-h-screen text-slate-100 relative bg-gradient-to-b from-[#15538a] via-[#122c42] to-black">
      <img
        src="/Images/background.svg"
        alt=""
        className="pointer-events-none select-none fixed inset-0 h-full w-full object-cover opacity-30"
      />
      <button
        onClick={() => navigate(-1)}
        className="fixed top-4 left-4 z-50 bg-white/90 text-slate-900 rounded-xl px-4 py-2 shadow-md border border-slate-200 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        ← Back
      </button>

      <main className="relative z-10 max-w-5xl mx-auto px-6 py-16 space-y-16">
        <header className="text-center">
          <h1 className="text-4xl font-bold mb-2">User Manual</h1>
          <p className="text-slate-300 text-lg">
            A complete guide to navigating and using the Guess Which? learning platform.
          </p>
        </header>

        {/* Table of Contents */}
        <section id="toc" className="space-y-4">
          <h2 className="text-2xl font-semibold border-b border-slate-600 pb-2">
            Table of Contents
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-4">
            <ul className="space-y-2">
              {left.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      goTo(s.id);
                    }}
                    className={`inline-flex items-center gap-2 hover:underline transition ${
                      activeId === s.id ? "text-white" : "text-slate-300"
                    }`}
                  >
                    <span className="text-slate-400 w-6 text-right">{i + 1}.</span>
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <ul className="space-y-2">
              {right.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      goTo(s.id);
                    }}
                    className={`inline-flex items-center gap-2 hover:underline transition ${
                      activeId === s.id ? "text-white" : "text-slate-300"
                    }`}
                  >
                    <span className="text-slate-400 w-6 text-right">{leftCount + i + 1}.</span>
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---- UPDATED SECTIONS ---- */}

        <section id="introduction" className="space-y-3 scroll-mt-24">
          <h2 className="text-2xl font-semibold">1. Introduction</h2>
          <p>
            Welcome to the <strong>‘Guess Which: The Research Game’</strong> Manual! Use the
            table of contents above to quickly access different parts of the application or scroll through
            this manual in logical order to follow the app’s flow.
          </p>
        </section>

        <section id="auth" className="space-y-3 scroll-mt-24">
          <h2 className="text-2xl font-semibold">2. Authentication</h2>
          <p>
            To start playing <strong> ‘Guess Which: The Research Game’ </strong>, you will need to sign in into an account
             or continue as a guest. To create a profile that persists your statistics and allows for 
             personalisation, you will need to create an account with email or continue with google. 
            Upon clicking the <strong>‘Create Account’ </strong> button on the home page, 
            you will have to fill in your relevant details in the page below,
             passwords must be more than six characters. If you do not wish to create an account,
             or continue with google, click <strong>'Sign in'</strong> and click the relevant buttons as seen below
          </p>
          <img
            src="/Images/Manual/signin.png"
            alt="Authentication flow screenshots"
            className="rounded-xl shadow-lg border border-slate-700 w-full max-w-3xl mx-auto"
          />
          <img
            src="/Images/Manual/createaccount.png"
            alt="create account image"
            className="rounded-xl shadow-lg border border-slate-700 w-full max-w-3xl mx-auto"
          />
          <p><strong>Sign up & Acccount Verification</strong></p>
          <img
            src="/Images/Manual/verifyemail.png"
            alt="Verify email image"
            className="rounded-xl shadow-lg border border-slate-700 w-full max-w-3xl mx-auto"
          />
          <p>
          Upon creating an account, 
          the above message will appear, 
          informing you to go to your email and check for a verification link.
          The email will look like this below, please check your spam folder if 
          the email does not appear in your main inbox.
          </p>
          <img
            src="/Images/Manual/verifygmail.png"
            alt="Verify Gmail image"
            className="rounded-xl shadow-lg border border-slate-700 w-full max-w-3xl mx-auto"
          />
          <p> <strong>Reset Password</strong></p>
          <p> If you happen to forget your password, 
            the <strong>‘Reset password’</strong> button in the sign in 
            page will prompt you to enter your email of your
            account where a email will be sent with a link to reset your 
            password as seen below.</p>
          <img
            src="/Images/Manual/resetgmail.png"
            alt="Reset Gmail image"
            className="rounded-xl shadow-lg border border-slate-700 w-full max-w-3xl mx-auto"
          />
        </section>

        <section id="navigation" className="space-y-3 scroll-mt-24">
          <h2 className="text-2xl font-semibold">3. Website Navigation & Dashboards</h2>
          <img
            src="/Images/Manual/maindash.png"
            alt="Main Dashboard image"
            className="rounded-xl shadow-lg border border-slate-700 w-full max-w-3xl mx-auto"
          />          
          <p>
            Upon successfully signing in, you will now encounter the main dashboard as pictured above for all the different features and actions that the user can complete. 
            An overview of where the buttons lead and the functionality behind those buttons is as follows:
          </p>
            <img
            src="/Images/Manual/normhomeicon.png"
            alt="Main Dashboard image"
            className="h-full"
          />   
            <li>
              <strong>Normal Homepage:</strong>  this button will lead you to the normal homepage as seen above. 
              You can join a game through a code given to you, or you can copy codes from the live games on the right.
            </li>
          <img
            src="/Images/Manual/normlibicon.png"
            alt=""
            className="h-full"
          /> 
            <li>
              <strong>Library:</strong> View default and classroom-shared decks. Inspect and preview
              cards.
            <img
            src="/Images/Manual/normlibdeck.png"
            alt=""
            className="h-full"
          />
            <img
            src="/Images/Manual/previewcard.png"
            alt=""
            className="h-full"
          />  
            </li>
          <img
            src="/Images/Manual/normclassicon.png"
            alt=""
            className="h-full"
          /> 
            <li>
              <strong>Classroom:</strong> This page will allow you to join a classroom using a code given to you by a classroom manager as a normal user. It also displayed the list of classrooms joined through this code. 
              This can be displayed as seen below:
          <img
            src="/Images/Manual/normclassdash.png"
            alt=""
            className="h-full"
          />               
            </li>
            <img
            src="/Images/Manual/normprofileicon.png"
            alt=""
            className="h-full"
          /> 
            <li>
              <strong>Profile:</strong> This page will allow you to view personal statistics and analytics of yourself, the normal user, such as win rate and cards you struggle with. 
              These can be displayed as seen below:
            <img
            src="/Images/Manual/normprofiledash.png"
            alt=""
            className="h-full"
          /> 
            </li>
            <img
            src="/Images/Manual/advanceddashicon.png"
            alt=""
            className="h-full"
          /> 
          <li>
            ADVANCED – Home- upon clicking this icon, you will be led to the advanced dashboard for extra features such as 
            global statistics, deck creation, classroom management and creation and game templates. 
            The first page you will encounter once clicking this button will provide an overview of statistics of 
            all users on the platform. The page is seen as below:
          </li>
            <img
            src="/Images/Manual/advanceddashhome.png"
            alt=""
            className="h-full"
          />
          <li>Quick Actions – Quick play, creates a lobby private or arena, 
            see Creating & Managing Lobbies for further information.</li>
            <li>Create a classroom – Allows advanced users to create joinable classrooms with codes.</li>
            <li>Create a Deck – Will lead to deck creation, see ADVANCED – Decks for further information.</li>
            <li> Create a Game Setting – Creates preset lobby settings that can be saved for future use, 
              see ADVANCED – Game Templates for more information.</li> 
            <li>Global Statistics – Measures total classrooms, games played and total students.</li>
            <li>Weekly Overview – Global visual view in bar form of games played per day of the week.</li>
            <li>High Performing students – List of students with highest win rates.</li>
            <p> Upon scrolling, down, more information can be found:</p>
            <img
            src="/Images/Manual/advanceddashhome2.png"
            alt=""
            className="h-full"
          />
          <li>Recent Classes – This will show classrooms recently created.</li>
          <li>Hardest Cards – Global cards that students struggle to guess.</li>
            <img
            src="/Images/Manual/advanceddeckicon.png"
            alt=""
            className="h-full"
          />
          <li>ADVANCED – Decks – this icon will lead you to deck creation in which you can view, edit, create or delete decks.
             This can be seen below:</li>
            <img
            src="/Images/Manual/advanceddeckdash.png"
            alt=""
            className="h-full"
          />
          <p>Decks can be created on the right side of the screen, once created to add, edit or delete cards in a deck, select the deck on the right side and click edit deck. The quick view feature displays same view that can be seen in ‘Library’. Once clicking on the edit deck button, 
            the user will then go into deck creation.</p>
          <img
            src="/Images/Manual/advancedclassicon.png"
            alt=""
            className="h-full"
          />
          <li>ADVANCED – Classrooms – this icon will lead you to classroom creation in which you can view, edit, create or delete classrooms. You can also start an arena under the classroom.  This can be seen in the two screens below, the first screen being what you see after initial click, 
            the second screen being the view button as seen below:</li> 
          <img
            src="/Images/Manual/advancedclassdash.png"
            alt=""
            className="h-full"
          />
          <img
            src="/Images/Manual/advancedclassview.png"
            alt=""
            className="h-full"
          /> 
          <p>The above screen displays statistics as the ADVANCED – Home page but is now contained to the students that are part of the classroom, as joinable by the pasteable code in the top right corner of the screen. Decks may be attached, 
            and individual students that have joined are seen at the bottom of the screen.</p>
          <img
            src="/Images/Manual/advancedgameicon.png"
            alt=""
            className="h-full"
          />
          <li>ADVANCED – Game Templates – this icon will lead you to game templates where you can create reusable game settings (clock time, deck size, penalties) 
            that can be reapplied to future games. This can be displayed as seen below:</li>
          <img
            src="/Images/Manual/advancedgamedash.png"
            alt=""
            className="h-full"
          />                                               
        </section>

        <section id="dashboards" className="space-y-3 scroll-mt-24">
          <h2 className="text-2xl font-semibold">4. Deck Creation</h2>
          <p>
            Upon clicking on edit deck, the user will see the following:
          </p>
            <img
            src="/Images/Manual/deckeditor.png"
            alt=""
            className="h-full"
          />
          <p>Decks can be uploaded in either a CSV or TXT format, as given in the template when clicked on. Add Card will add a new card to the deck, where title, description, icon and category can be changed, edited and added to the deck. The filter button, can filter through the different categories, allowing for ease of navigation. The replace mode, creates a entirely new deck from scratch when uploaded, 
            the append mode, adds on additional cards when the user uploads more cards.</p>
            <img
            src="/Images/Manual/deckpre.png"
            alt=""
            className="h-full"
          />
          <p>Upon importing, the above screen will preview the deck,
             ensuring the user has not incorrectly formatted the cards.</p>
            <img
            src="/Images/Manual/deckeditorcards.png"
            alt=""
            className="h-full"
          />
          <p>Above is a preview of cards filtered by the ‘Paradigm’ category.</p>
            <img
            src="/Images/Manual/deckeditorsingle.png"
            alt=""
            className="h-full"
          />
        <p>Upon selecting a card, the user will see the above screen, with the edit button allowing them to edit the details of the card. 
          The user can also see a close up of the individual cards using the next and prev buttons.</p>
            <img
            src="/Images/Manual/deckeditorcatcol.png"
            alt=""
            className="h-full"
          />
          <p>The above screen highlights how the user can assign different colours to different categories.</p>                        
        </section>

        <section id="lobbies" className="space-y-3 scroll-mt-24">
          <h2 className="text-2xl font-semibold">5. Creating & Managing Lobbies</h2>
          <p>
            Upon clicking create a game in the home page or quick play the advanced home page,
             you will encounter the screen below:
          </p>
          <img
            src="/Images/Manual/gamelobby.png"
            alt=""
            className="h-full"
          />
          <ul className="list-disc list-inside text-slate-300">
            <li>
              <strong>Lobby Type:</strong> The current lobby types are as follows; Private, Arena and Tournament (coming soon). The main difference between these  lobby types is  whether as the user you would like a 1-v-1 style game, in this case private, or Arena/Tournament in which multiple users can enter your lobby to play concurrent games of Guess Which, 
              where the winner of the Arena/Tournament is decided after several rounds of the game are played.
            </li>
            <li>
              <strong>Private:</strong> A private lobby is set up for an individual 1 on 1 game to take place between two users. Upon creation of the lobby, User A will provide User B with a game code that can be entered in the normal home page. User C can join with this code as well, 
              but as a spectator to watch the game, not participate.
            </li>
            <li>
              <strong>Arena:</strong> An Arena lobby, typically set up by a teacher that has created a classroom, is a series of guess which games in which up to 50 users may join. Once the lobby is started, multiple 1v1 games will occur concurrently, 
              where the user with the most wins is crowned the arena champion.
            </li>
          </ul>
          <p>
              <strong>Game Settings</strong>
          </p>
          <ul className="list-disc list-inside text-slate-300">
            <li>
              <strong>Board Size:</strong> This determines how many cards will be in play on each users board. 
              By default this is 15.
            </li>
            <li>
              <strong>Player limit:</strong> An arena/tournament setting, 
              this determines the maximum amount of players in a lobby.
            </li>
            <li>
              <strong>Game Time:</strong> The amount of time each player is given for their turns. 
              By default, this is 5 minutes.
            </li>
            <li>
              <strong>Increment:</strong> The amount of extra time that is given to a player once they make their turn.
               By default, this is 5 seconds.
            </li>
            <li>
              <strong>Deck:</strong> Which available cards will be in the pool to be selected and used in the board.
            </li>
            <li>
              <strong>Max Penalties:</strong> The maximum amount of penalty given when a user makes a bad faith answer (e.g. Answering no to the question ‘Is this card a method?’ when the card is a method)
            </li>
            <li>
              <strong>Game Templates:</strong> Made by advanced users, these templates can be applied by clicking the apply button, which will fill out all the fields as described above.
            </li>
        </ul>
          <img
            src="/Images/Manual/gamelobbyinlobby.png"
            alt=""
            className="h-full"
          />
          <p>Once you have created a lobby with your desired settings, you will encounter the screen above.</p>        
          <ul className="list-disc list-inside text-slate-300">
              <li>
                <strong>List of Participants:</strong> A list of all users, in arena this includes multiple players and spectators, for private, a maximum of two players plus spectators. Tags are also assigned to individual players for clarification, 
                such as ‘host’ or ‘you’ to signify the roles of each user to you.
              </li>
              <li>
                <strong>Lobby Actions:</strong> Start lobby begins the games, 
                refresh users updates the list of participants and exit lobby.
              </li>
              <li>
                <strong>Pasteable Lobby Code:</strong> Code generated upon creation of lobby that is given to users to join the lobby.
              </li>
              <li>
                <strong>Game Settings:</strong> An overview of settings created for the lobby made on create game screen or from list of previously made game templates.
              </li>
              <li>
                <strong>Preview Deck:</strong>Displays cards that are available 
                to be selected in this lobby with details on title, icon, category and description.
              </li>
          </ul>
        </section>

        <section id="gameplay" className="space-y-3 scroll-mt-24">
          <h2 className="text-2xl font-semibold">6. Gameplay Guide</h2>
          <p>
            Upon starting the lobby, as a player, you will be prompted to select one of your cards 
            from your board as seen below.  In the open chat, players will ask questions to the 
            opponent in hopes of deducing what their card might be. 
            After asking questions, players will then flip their cards based on the information they received
             from the answers the opponent has given them. If the opponent has answered truthfully, they will 
             not receive any penalties, however if answered in bad faith, AI moderation will issue a penalty 
             to that player. 
            Once a player guesses the card successfully, the game ends.
          </p>
          <img
            src="/Images/Manual/ingame.png"
            alt=""
            className="h-full"
          />
          <ul className="list-disc list-inside text-slate-300">
            <li>
              <strong>Your Board:</strong> The opponents card lies somewhere in here; the player must flip the cards to deduce which one it is. 
              The total cards be increased in game settings.
            </li>
            <li>
              <strong>Information Button:</strong> Once clicked, the user can view additional information on the card.
            </li>
            <li>
              <strong>Flipped Card:</strong> This is how a card looks when the card has been flipped.
            </li>
            <li>
              <strong>Penalties:</strong> AI moderation detects bad-faith answers and issues
              penalties.
            </li>
            <li>
              <strong>Game Clock:</strong> These displays how much time left for you and your opponent, 
              if this runs out, that player loses.
            </li>
            <li>
              <strong>Game State Reminder:</strong> This message aids the users as to whether it is their turn or not, 
              it also informs if they are waiting for the opponent to select their card or not.
            </li>
            <li>
              <strong>Game Actions:</strong> ‘Forfeit’ is if the game is likely lost, as respect to the opponent, ends the game quickly. 
              ‘Guess’ allows the user to make a guess on what the card is.
            </li>
            <li>
              <strong>Your Card Selected:</strong> What card your opponent is trying to guess.
            </li>
            <li>
              <strong>Opponent's Board</strong> The state of the opponent’s board, including which cards are flipped, 
              helpful to indicate how behind or ahead the player is.
            </li>
          </ul>
          <p>
              <strong>Post Game Screen:</strong>
          </p>
          <img
            src="/Images/Manual/postgamescreen.png"
            alt=""
            className="h-full"
          />
          <p>After completing the game, the player will encounter the post-game screen above. 
            Here quick statistics such as your card, the opponent’s card and other time related statistics are 
            displayed for the user. A time stamped chat log can also be viewed on the right, with moderator decisions.
             If the user decides to click play again, they will rejoin the game lobby page as previously described. 
            Exit will lead them to the normal home dashboard.</p>
        </section>

        {/* ---- UNCHANGED SECTIONS 7–9 ---- */}

        <div className="pt-6">
          <button
            onClick={() => goTo("toc")}
            className="rounded-md border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10"
          >
            Back to top
          </button>
        </div>
      </main>
    </div>
  );
}
