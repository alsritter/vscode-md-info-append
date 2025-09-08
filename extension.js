// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
const vscode = require('vscode')

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  // Use the console to output diagnostic information (console.log) and errors (console.error)
  // This line of code will only be executed once when your extension is activated
  console.log('Congratulations, your extension "UpdateTime" is now active!')

  // 这个命令必须在 package.json 里面定义
  // 通过这个registerCommand方法，传入的两个参数分别是 命令名（和package.json里注册的要一样） 和该命令的回调函数
  let updateTime = vscode.commands.registerCommand(
    'MyMarkdownPlugin.updateMarkdownTime',
    function () {
      let editor = vscode.window.activeTextEditor
      // editor 是否为 undefined，是的话就结束命令的运行。
      if (!editor) {
        return
      }

      let flag = 0
      // 逐行读取，直到读到updated为止
      for (let index = 0; index < 35; index++) {
        if (editor.document.lineAt(index).text.indexOf('updated') != -1) {
          flag = index
          break
        }
      }

      let timeStr = 'updated: ' + getTimeStr()

      // 修改原本的那行，使用edit的api edit的参数是一个回调函数(会传入一个TextEditorEdit)
      editor.edit((editBuilder) => {
        // 替换为timeStr
        editBuilder.replace(editor.document.lineAt(flag).range, timeStr)
      })

      // js的 ${} 是可以在模板 字符串 中包含表达式
      vscode.window.showInformationMessage('Update to: ' + timeStr)
    }
  )

  // 自动添加一个顶部栏
  let insertColumn = vscode.commands.registerCommand(
    'MyMarkdownPlugin.insertMarkdownColumn',
    async () => {
      let editor = vscode.window.activeTextEditor
      // editor 是否为 undefined，是的话就结束命令的运行。
      if (!editor) return

      const config = vscode.workspace.getConfiguration()

      // 取得文件名 (兼容 Windows、macOS 和 Linux)
      let filePath = editor.document.fileName
      let fileName = filePath.substring(
        Math.max(filePath.lastIndexOf('\\'), filePath.lastIndexOf('/')) + 1,
        filePath.lastIndexOf('.')
      )

      let url = ''
      if (config.get('markdown.isRandom')) {
        url = getRandomUrl()
      }

      // 检查是否已存在头部信息
      const documentText = editor.document.getText()
      const existingHeader = parseExistingHeader(documentText)
      
      // 默认不生成 AI 标签，只有在专门的命令中才生成
      let tags = []
      let categories = []

      if (existingHeader) {
        // 更新现有头部信息
        await updateExistingHeader(editor, existingHeader, fileName, url, tags, categories)
        vscode.window.showInformationMessage('Header information updated!')
      } else {
        // 插入新的头部信息
        await insertNewHeader(editor, fileName, url, tags, categories)
        vscode.window.showInformationMessage('Header information inserted!')
      }
    }
  )

  // 单独生成 AI 标签的命令
  let generateAITagsCommand = vscode.commands.registerCommand(
    'MyMarkdownPlugin.generateAITags',
    async () => {
      let editor = vscode.window.activeTextEditor
      if (!editor) return

      const config = vscode.workspace.getConfiguration()
      const documentText = editor.document.getText()
      
      if (!config.get('markdown.openaiBaseUrl') || !config.get('markdown.openaiApiKey')) {
        vscode.window.showErrorMessage('Please configure OpenAI Base URL and API Key in settings')
        return
      }

      vscode.window.showInformationMessage('Generating AI tags and categories...')
      const result = await generateAITags(documentText, config)
      
      if (result.tags.length > 0 || result.categories.length > 0) {
        const message = `Generated tags: ${result.tags.join(', ')}\nCategories: ${result.categories.join(', ')}`
        vscode.window.showInformationMessage(message)
        
        // 尝试更新文档中的标签和分类
        const existingHeader = parseExistingHeader(documentText)
        if (existingHeader) {
          const tagsStr = result.tags.length > 0 ? `[${result.tags.map(tag => `"${tag}"`).join(', ')}]` : '[]'
          const categoriesStr = result.categories.length > 0 ? `[${result.categories.map(cat => `"${cat}"`).join(', ')}]` : '[]'
          
          // 查找 tags 和 categories 行并替换
          for (let i = existingHeader.startLine + 1; i <= existingHeader.endLine - 1; i++) {
            const line = editor.document.lineAt(i)
            if (line.text.trim().startsWith('tags:') && result.tags.length > 0) {
              await editor.edit((editBuilder) => {
                editBuilder.replace(line.range, `tags: ${tagsStr}`)
              })
            } else if (line.text.trim().startsWith('categories:') && result.categories.length > 0) {
              await editor.edit((editBuilder) => {
                editBuilder.replace(line.range, `categories: ${categoriesStr}`)
              })
            }
          }
        }
      } else {
        vscode.window.showWarningMessage('No tags or categories generated')
      }
    }
  )

  /* 添加一次性的命令，当该拓展停用，
		 在subscriptions里注册的命令都失效
		（subscriptions是个数组）
	*/
  context.subscriptions.push(updateTime, insertColumn, generateAITagsCommand)
}
exports.activate = activate

// 获取当前时间 返回格式：2020-06-29 19:16:49
function getTimeStr() {
  let datetime = new Date()
  let year = datetime.getFullYear()
  let month = datetime.getMonth()
  let date = datetime.getDate()
  let hour = datetime.getHours()
  let minute = datetime.getMinutes()
  let second = datetime.getSeconds()

  return (
    year +
    '-' +
    (month + 1 >= 10 ? month + 1 : '0' + (month + 1)) +
    '-' +
    (date + 1 < 10 ? '0' + date : date) +
    ' ' +
    (hour + 1 < 10 ? '0' + hour : hour) +
    ':' +
    (minute + 1 < 10 ? '0' + minute : minute) +
    ':' +
    (second + 1 < 10 ? '0' + second : second)
  )
}

function getRandomUrl() {
  const config = vscode.workspace.getConfiguration();
  const imgArr = config.get('markdown.imgArr'); // 获取指定配置项

  let num = Math.floor(Math.random() * imgArr.length)
  return imgArr[num]
}

// 解析现有的头部信息
function parseExistingHeader(documentText) {
  const lines = documentText.split('\n')
  if (lines[0] !== '---') {
    return null
  }
  
  let endIndex = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') {
      endIndex = i
      break
    }
  }
  
  if (endIndex === -1) {
    return null
  }
  
  const headerLines = lines.slice(1, endIndex)
  const header = {}
  
  for (const line of headerLines) {
    const colonIndex = line.indexOf(':')
    if (colonIndex > 0) {
      const key = line.substring(0, colonIndex).trim()
      const value = line.substring(colonIndex + 1).trim()
      header[key] = value
    }
  }
  
  return {
    header,
    startLine: 0,
    endLine: endIndex
  }
}

// 更新现有头部信息
async function updateExistingHeader(editor, existingHeader, fileName, url, tags, categories) {
  const currentTime = getTimeStr()
  const tagsStr = tags.length > 0 ? `[${tags.map(tag => `"${tag}"`).join(', ')}]` : '[]'
  const categoriesStr = categories.length > 0 ? `[${categories.map(cat => `"${cat}"`).join(', ')}]` : (existingHeader.header.categories || '[]')
  
  let str = '---\n'
  str += `title: ${fileName}\n`
  str += `date: ${existingHeader.header.date || currentTime}\n`
  str += `tags: ${tagsStr}\n`
  str += `categories: ${categoriesStr}\n`
  str += `updated: ${currentTime}\n`
  str += `cover: ${url || existingHeader.header.cover || ''}\n`
  str += '---\n'
  
  await editor.edit((editBuilder) => {
    const startPos = new vscode.Position(0, 0)
    const endPos = new vscode.Position(existingHeader.endLine + 1, 0)
    const range = new vscode.Range(startPos, endPos)
    editBuilder.replace(range, str)
  })
}

// 插入新的头部信息
async function insertNewHeader(editor, fileName, url, tags, categories) {
  const currentTime = getTimeStr()
  const tagsStr = tags.length > 0 ? `[${tags.map(tag => `"${tag}"`).join(', ')}]` : '[]'
  const categoriesStr = categories.length > 0 ? `[${categories.map(cat => `"${cat}"`).join(', ')}]` : '[]'
  
  let str = '---\n'
  str += `title: ${fileName}\n`
  str += `date: ${currentTime}\n`
  str += `tags: ${tagsStr}\n`
  str += `categories: ${categoriesStr}\n`
  str += `updated: ${currentTime}\n`
  str += `cover: ${url}\n`
  str += '---\n'
  
  await editor.edit((editBuilder) => {
    editBuilder.insert(new vscode.Position(0, 0), str)
  })
}

// 使用 OpenAI 生成标签
async function generateAITags(documentText, config) {
  const baseUrl = config.get('markdown.openaiBaseUrl')
  const apiKey = config.get('markdown.openaiApiKey')
  const model = config.get('markdown.openaiModel') || 'gpt-3.5-turbo'
  
  if (!baseUrl || !apiKey) {
    return []
  }
  
  try {
    // 移除头部信息，只分析内容
    const contentWithoutHeader = removeHeader(documentText)
    
    // 限制内容长度以节省 token
    const content = contentWithoutHeader.substring(0, 3000)
    
    // 定义 Function Call 的结构
    const functions = [{
      name: "generate_markdown_tags",
      description: "Generate relevant tags for markdown document content",
      parameters: {
        type: "object",
        properties: {
          tags: {
            type: "array",
            items: {
              type: "string"
            },
            description: "An array of relevant tags for the document content. Should be 3-8 concise and accurate tags that describe the main topics, technologies, concepts, or themes in the document.",
            minItems: 3,
            maxItems: 8
          },
          categories: {
            type: "array",
            items: {
              type: "string"
            },
            description: "An array of 1-3 broad categories that the document belongs to (e.g., 'Technology', 'Tutorial', 'Personal', 'Work', 'Learning')",
            minItems: 1,
            maxItems: 3
          }
        },
        required: ["tags", "categories"]
      }
    }]
    
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model,
        messages: [
          {
            role: 'system',
            content: '你是一个专业的文档分析助手。请分析文档内容并生成准确的标签和分类。标签应该简洁且具体，能够准确描述文档的技术栈、主题、概念或用途。分类应该是更广泛的领域分类。'
          },
          {
            role: 'user',
            content: `请分析以下文档内容并生成相关的标签和分类：\n\n${content}`
          }
        ],
        functions: functions,
        function_call: { name: "generate_markdown_tags" },
        temperature: 0.3
      })
    })
    
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`)
    }
    
    const data = await response.json()
    const functionCall = data.choices[0]?.message?.function_call
    
    if (functionCall && functionCall.name === 'generate_markdown_tags') {
      try {
        const result = JSON.parse(functionCall.arguments)
        return {
          tags: result.tags || [],
          categories: result.categories || []
        }
      } catch (parseError) {
        console.error('Failed to parse function call result:', parseError)
        return { tags: [], categories: [] }
      }
    }
    
    return { tags: [], categories: [] }
  } catch (error) {
    console.error('Failed to generate AI tags:', error)
    vscode.window.showWarningMessage('Failed to generate AI tags: ' + error.message)
    return { tags: [], categories: [] }
  }
}

// 移除头部信息
function removeHeader(documentText) {
  const lines = documentText.split('\n')
  if (lines[0] !== '---') {
    return documentText
  }
  
  let endIndex = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') {
      endIndex = i
      break
    }
  }
  
  if (endIndex === -1) {
    return documentText
  }
  
  return lines.slice(endIndex + 1).join('\n')
}


// this method is called when your extension is deactivated
function deactivate() {}

module.exports = {
  activate,
  deactivate,
}
