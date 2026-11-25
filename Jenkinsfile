pipeline {
    agent any

    stages {
        stage('Pull Built Commit') {
            steps {
                checkout scm
                sh 'git rev-parse --short HEAD'
            }
        }

        stage('Apply & Rollout') {
            steps {
                script {
                    def kubectl = sh(
                        script: 'command -v kubectl || echo /var/jenkins_home/tools/bin/kubectl',
                        returnStdout: true
                    ).trim()

                    echo "Applying K3s manifests in namespace athar..."
                    sh "${kubectl} apply -f k8s/athar.yaml"

                    echo "Restarting deployment/athar in namespace athar..."
                    sh "${kubectl} rollout restart deployment/athar -n athar"
                    sh "${kubectl} rollout status deployment/athar -n athar --timeout=300s"
                }
            }
        }
    }
}
