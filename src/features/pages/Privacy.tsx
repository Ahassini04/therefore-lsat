export function Privacy() {
  return (
    <div className="wrap page privacy">
      <div className="pagehead">
        <div>
          <h1>Privacy</h1>
          <p>Short version: your answers stay yours, and nothing is sold or shared.</p>
        </div>
      </div>
      <section className="sect">
        <h2>Without an account</h2>
        <p>
          Everything you do — answers, timings, sprint scores and settings — is saved only in this browser. Nothing leaves your device, and there are no
          analytics, ads or tracking cookies.
        </p>
      </section>
      <section className="sect">
        <h2>If you sign in with Google</h2>
        <p>
          Google tells us your name, email address and profile picture. We use them only to show who is signed in and to keep a copy of your progress so it
          follows you between devices. That copy is stored with Supabase, our database host, and only your own account can read or change it.
        </p>
        <p>We don’t ask Google for anything else, and we never post, email or share anything on your behalf.</p>
      </section>
      <section className="sect">
        <h2>Deleting your data</h2>
        <p>
          Open Settings (the button at the top right) and choose <b>Erase all progress</b>. That removes it from this browser and, if you are signed in, from
          the cloud copy too. Signing out keeps the cloud copy so you can pick up again later. To have your sign-in record removed as well, ask the person who
          shared this site with you.
        </p>
      </section>
    </div>
  )
}
