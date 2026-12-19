import { Link, Outlet } from "react-router";

export default function App() {
  return (
    <>
      {
        // You can make your version here, but if not you can open the comments
        //  <nav>
        //  <Link to="/">Home</Link>
        //   </nav>
      }
      <main>
        <Outlet />
      </main>
    </>
  );
}
