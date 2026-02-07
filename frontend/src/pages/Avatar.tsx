import { Link, useNavigate } from "react-router-dom";
import { useState, useMemo } from "react";
import "./other_pages.css";

export default function Avatar() {
  const navigate = useNavigate();

  // 폴더에 있는 개별 아이콘 PNG 경로 (스프라이트 안 씀)
  const avatars = useMemo(
    () => [
      "/Images/Avatar/icon_1_1.png",
      "/Images/Avatar/icon_1_2.png",
      "/Images/Avatar/icon_1_3.png",
      "/Images/Avatar/icon_1_4.png",
      "/Images/Avatar/icon_1_5.png",
      "/Images/Avatar/icon_2_1.png",
      "/Images/Avatar/icon_2_2.png",
      "/Images/Avatar/icon_2_3.png",
      "/Images/Avatar/icon_2_4.png",
      "/Images/Avatar/icon_2_5.png",
      "/Images/Avatar/icon_3_1.png",
      "/Images/Avatar/icon_3_2.png",
      "/Images/Avatar/icon_3_3.png",
      "/Images/Avatar/icon_3_4.png",
      "/Images/Avatar/icon_3_5.png",
    ],
    []
  );

  // 기존 키를 그대로 사용해서(호환) 저장/불러오기
  const [selected, setSelected] = useState<number>(() => {
    const saved = localStorage.getItem("avatarSpriteIdx");
    const n = saved ? Number(saved) : NaN;
    return Number.isFinite(n) ? Math.max(0, Math.min(avatars.length - 1, n)) : 0;
  });

  const handleSave = () => {
    localStorage.setItem("avatarSpriteIdx", String(selected));
    navigate(-1); // 이전 페이지로
  };

  return (
    <>
      <main className="hero">
        <img className="hero-bg" src="/Images/background.png" alt="" />
        <div className="form-frame">
          <div className="form-inner avatar-layout">
            {/* 왼쪽: 미리보기 + 저장 */}
            <div className="left-col">
              <p className="panel-title">Choose your avatar!</p>

              <div className="avatar-circle">
                <img
                  className="avatar-img"
                  src={avatars[selected]}
                  alt={`Selected avatar ${selected + 1}`}
                />
              </div>

              <button className="btn-cta" type="button" onClick={handleSave}>
                Save &amp; Return
              </button>
            </div>

            {/* 오른쪽: 그리드 */}
            <div className="right-col">
              <ul className="avatar-grid" role="list">
                {avatars.map((src, i) => (
                  <li key={src}>
                    <button
                      type="button"
                      className={`avatar-item ${selected === i ? "is-selected" : ""}`}
                      aria-label={`Choose avatar ${i + 1}`}
                      aria-pressed={selected === i}
                      onClick={() => setSelected(i)}
                    >
                      <img className="avatar-thumb" src={src} alt="" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <p className="signin-hint">
          Already have an account? <Link to="/signin">Sign In</Link>
        </p>
      </main>
    </>
  );
} 