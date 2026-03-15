import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { saveDocument, streamRagChat } from "./api";

const initialUploadForm = {
  title: "",
  docType: "manual",
  bucketName: "spring-ai-rag-bucket",
  objectKey: "",
  metadata: "",
};

const navigationItems = [
  { key: "search", label: "知识检索", description: "RAG 问答" },
  { key: "upload", label: "文档上传", description: "文档登记" },
];

function formatFileSize(size) {
  if (!size) {
    return "-";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function App() {
  const [activeTab, setActiveTab] = useState("search");
  const [uploadForm, setUploadForm] = useState(initialUploadForm);
  const [selectedFile, setSelectedFile] = useState(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitMessage, setSubmitMessage] = useState("");

  function handleUploadFieldChange(event) {
    const { name, value } = event.target;
    setUploadForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null;
    setSelectedFile(file);
    setSubmitMessage("");

    if (!file) {
      return;
    }

    const objectKey = `${new Date().toISOString().slice(0, 10)}/${file.name}`;

    setUploadForm((prev) => ({
      ...prev,
      title: prev.title || file.name.replace(/\.[^.]+$/, ""),
      objectKey,
    }));
  }

  async function handleAskSubmit(event) {
    event.preventDefault();
    if (!question.trim()) {
      setError("请输入要检索的问题");
      return;
    }

    setLoading(true);
    setError("");
    setAnswer("");

    try {
      await streamRagChat(question.trim(), (chunk) => {
        setAnswer((prev) => prev + chunk);
      });
    } catch (requestError) {
      setError(requestError.message || "知识库检索失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  async function handleUploadSubmit(event) {
    event.preventDefault();
    setSubmitLoading(true);
    setSubmitMessage("");
    setError("");

    try {
      let metadata = {};
      if (uploadForm.metadata.trim()) {
        metadata = JSON.parse(uploadForm.metadata);
      }

      const payload = {
        title: uploadForm.title,
        docType: uploadForm.docType,
        fileName: selectedFile?.name || "",
        fileExt: selectedFile?.name?.split(".").pop() || "",
        fileSize: selectedFile?.size || 0,
        bucketName: uploadForm.bucketName,
        objectKey: uploadForm.objectKey,
        metadata,
      };

      await saveDocument(payload);
      setSubmitMessage("文档记录已保存，当前上传入口已可以继续配合后端接口联调。");
      setUploadForm(initialUploadForm);
      setSelectedFile(null);
    } catch (submitError) {
      if (submitError instanceof SyntaxError) {
        setError("扩展元数据不是合法 JSON，请检查后重试");
      } else {
        setError(submitError.message || "保存失败，请稍后再试");
      }
    } finally {
      setSubmitLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <span className="brand-mark">R</span>
          <div>
            <h1>RAG Console</h1>
            <p>Spring AI Knowledge Base</p>
          </div>
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          {navigationItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`nav-item ${activeTab === item.key ? "active" : ""}`}
              onClick={() => {
                setActiveTab(item.key);
                setError("");
              }}
            >
              <span className="nav-label">{item.label}</span>
              <span className="nav-desc">{item.description}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="status-card">
            <span className="status-dot" />
            <div>
              <strong>服务联调中</strong>
              <p>API 代理到 127.0.0.1:8888</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div>
            <span className="topbar-kicker">Admin Workspace</span>
            <h2>{activeTab === "search" ? "知识检索" : "文档上传"}</h2>
          </div>
          <div className="topbar-badge">
            <span>Blue / Red Minimal</span>
          </div>
        </header>

        {error ? <div className="banner banner-error">{error}</div> : null}
        {submitMessage && activeTab === "upload" ? (
          <div className="banner banner-success">{submitMessage}</div>
        ) : null}

        {activeTab === "search" ? (
          <section className="content-view">
            <div className="hero-panel">
              <div>
                <span className="section-kicker">Semantic Retrieval</span>
                <h3>用自然语言查询知识库</h3>
                <p>
                  页面直接调用 <code>/api/test/rag-chat</code>，按流式返回逐段渲染回答。
                </p>
              </div>
              <div className="hero-metrics">
                <div className="metric-card">
                  <span>Mode</span>
                  <strong>RAG</strong>
                </div>
                <div className="metric-card">
                  <span>Response</span>
                  <strong>SSE</strong>
                </div>
              </div>
            </div>

            <div className="workspace-grid">
              <section className="card">
                <div className="card-head">
                  <h4>提问输入</h4>
                  <p>适合先验证检索链路与回答质量。</p>
                </div>

                <form className="form-stack" onSubmit={handleAskSubmit}>
                  <label className="field">
                    <span>问题内容</span>
                    <textarea
                      className="question-input"
                      value={question}
                      onChange={(event) => setQuestion(event.target.value)}
                      placeholder="例如：员工请假制度里，年假计算规则是怎样的？"
                      rows={7}
                    />
                  </label>

                  <div className="action-row">
                    <button className="primary-button" type="submit" disabled={loading}>
                      {loading ? "检索中..." : "开始检索"}
                    </button>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => {
                        setQuestion("");
                        setAnswer("");
                        setError("");
                      }}
                    >
                      清空内容
                    </button>
                  </div>
                </form>
              </section>

              <section className="card answer-card">
                <div className="card-head">
                  <h4>回答结果</h4>
                  <p>{loading ? "正在接收流式返回..." : "当前展示最新一次知识库回答。"}</p>
                </div>

                {!answer && !loading ? (
                  <div className="empty-box">
                    输入问题后，这里会展示基于知识库检索生成的回答内容。
                  </div>
                ) : null}

                {loading && !answer ? <div className="empty-box">正在检索知识库并生成回答...</div> : null}

                {answer ? (
                  <div className="answer-content markdown-body">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
                  </div>
                ) : null}
              </section>
            </div>
          </section>
        ) : (
          <section className="content-view">
            <div className="hero-panel">
              <div>
                <span className="section-kicker">Document Intake</span>
                <h3>登记待入库文档</h3>
                <p>
                  当前上传区仍然走 <code>/api/documents</code> 保存文档记录，方便和后端逐步联调。
                </p>
              </div>
              <div className="hero-metrics single">
                <div className="metric-card">
                  <span>Storage</span>
                  <strong>MinIO</strong>
                </div>
              </div>
            </div>

            <section className="card upload-card">
              <div className="card-head">
                <h4>文档信息</h4>
                <p>后续如果补齐真实上传接口，这里可以直接接入 multipart 文件上传。</p>
              </div>

              <form className="form-stack" onSubmit={handleUploadSubmit}>
                <label className="field">
                  <span>选择文件</span>
                  <input type="file" onChange={handleFileChange} />
                </label>

                <div className="form-grid">
                  <label className="field">
                    <span>文档标题</span>
                    <input
                      name="title"
                      value={uploadForm.title}
                      onChange={handleUploadFieldChange}
                      placeholder="例如：员工手册"
                      required
                    />
                  </label>

                  <label className="field">
                    <span>文档类型</span>
                    <input
                      name="docType"
                      value={uploadForm.docType}
                      onChange={handleUploadFieldChange}
                      placeholder="manual / contract / resume"
                      required
                    />
                  </label>

                  <label className="field">
                    <span>Bucket 名称</span>
                    <input
                      name="bucketName"
                      value={uploadForm.bucketName}
                      onChange={handleUploadFieldChange}
                      placeholder="spring-ai-rag-bucket"
                      required
                    />
                  </label>

                  <label className="field">
                    <span>对象路径</span>
                    <input
                      name="objectKey"
                      value={uploadForm.objectKey}
                      onChange={handleUploadFieldChange}
                      placeholder="2026-03-15/manual.pdf"
                      required
                    />
                  </label>
                </div>

                <label className="field">
                  <span>扩展元数据 JSON</span>
                  <textarea
                    name="metadata"
                    value={uploadForm.metadata}
                    onChange={handleUploadFieldChange}
                    placeholder='例如：{"source":"admin","tags":["faq","internal"]}'
                    rows={8}
                  />
                </label>

                <div className="file-meta">
                  <span>当前文件</span>
                  <strong>{selectedFile ? selectedFile.name : "尚未选择文件"}</strong>
                  <em>{selectedFile ? formatFileSize(selectedFile.size) : "等待本地文件"}</em>
                </div>

                <div className="action-row">
                  <button className="primary-button" type="submit" disabled={submitLoading}>
                    {submitLoading ? "保存中..." : "保存文档记录"}
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => {
                      setUploadForm(initialUploadForm);
                      setSelectedFile(null);
                      setSubmitMessage("");
                      setError("");
                    }}
                  >
                    重置表单
                  </button>
                </div>
              </form>
            </section>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
