# Git Configuration Script for Street Theory
# Configures Git for THIS folder only

Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "        🔧 GIT CONFIGURATION WIZARD" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# Check if git is installed
try {
    $gitVersion = git --version
    Write-Host "✅ Git is installed: $gitVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Git is not installed!" -ForegroundColor Red
    Write-Host "Please install Git from: https://git-scm.com/download/win" -ForegroundColor Yellow
    exit
}

Write-Host ""

# Get user input
Write-Host "📝 Enter your details:" -ForegroundColor Yellow
Write-Host ""

$userName = Read-Host "Your Name (e.g., John Doe)"
$userEmail = Read-Host "Your Email (e.g., john@example.com)"

Write-Host ""

# Validate input
if ([string]::IsNullOrWhiteSpace($userName) -or [string]::IsNullOrWhiteSpace($userEmail)) {
    Write-Host "❌ Name and email are required!" -ForegroundColor Red
    exit
}

# Configure Git for this repository only
Write-Host "⚙️  Configuring Git for this folder..." -ForegroundColor Yellow

try {
    git config user.name "$userName"
    git config user.email "$userEmail"
    
    Write-Host "✅ Git configured successfully!" -ForegroundColor Green
    Write-Host ""
    
    # Verify configuration
    Write-Host "📋 Configuration:" -ForegroundColor Cyan
    $configuredName = git config user.name
    $configuredEmail = git config user.email
    
    Write-Host "   Name:  $configuredName" -ForegroundColor White
    Write-Host "   Email: $configuredEmail" -ForegroundColor White
    Write-Host ""
    
} catch {
    Write-Host "❌ Error configuring Git: $_" -ForegroundColor Red
    exit
}

# Check if git repository exists
if (-not (Test-Path .git)) {
    Write-Host "📦 Initializing Git repository..." -ForegroundColor Yellow
    git init
    Write-Host "✅ Git repository initialized" -ForegroundColor Green
    Write-Host ""
} else {
    Write-Host "✅ Git repository already initialized" -ForegroundColor Green
    Write-Host ""
}

# Check status
Write-Host "📊 Git Status:" -ForegroundColor Cyan
Write-Host ""
git status --short | Select-Object -First 10
Write-Host ""

# Ask if user wants to commit
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
$commit = Read-Host "Do you want to commit all changes? (y/n)"

if ($commit -eq 'y' -or $commit -eq 'Y') {
    Write-Host ""
    Write-Host "📦 Staging all files..." -ForegroundColor Yellow
    git add .
    
    $commitMessage = Read-Host "Commit message (or press Enter for default)"
    
    if ([string]::IsNullOrWhiteSpace($commitMessage)) {
        $commitMessage = "Initial commit - Street Theory ecommerce app"
    }
    
    Write-Host "💾 Committing changes..." -ForegroundColor Yellow
    git commit -m "$commitMessage"
    
    Write-Host "✅ Changes committed!" -ForegroundColor Green
    Write-Host ""
}

# Show next steps
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "        ✅ GIT SETUP COMPLETE!" -ForegroundColor Green
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 Next Steps:" -ForegroundColor Yellow
Write-Host ""
Write-Host "1. Create GitHub repository:" -ForegroundColor White
Write-Host "   https://github.com/new" -ForegroundColor Cyan
Write-Host ""
Write-Host "2. Connect to GitHub (replace YOUR_USERNAME):" -ForegroundColor White
Write-Host "   git remote add origin https://github.com/YOUR_USERNAME/street-theoryy.git" -ForegroundColor Cyan
Write-Host "   git branch -M main" -ForegroundColor Cyan
Write-Host "   git push -u origin main" -ForegroundColor Cyan
Write-Host ""
Write-Host "3. Deploy to Netlify:" -ForegroundColor White
Write-Host "   https://app.netlify.com/" -ForegroundColor Cyan
Write-Host "   Import from GitHub → Select street-theoryy" -ForegroundColor Cyan
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press any key to exit..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
